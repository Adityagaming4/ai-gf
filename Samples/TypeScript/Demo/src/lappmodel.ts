/**
 * Copyright(c) Live2D Inc. All rights reserved.
 *
 * Use of this source code is governed by the Live2D Open Software license
 * that can be found at https://www.live2d.com/eula/live2d-open-software-license-agreement_en.html.
 */

import { CubismDefaultParameterId } from '@framework/cubismdefaultparameterid';
import { CubismModelSettingJson } from '@framework/cubismmodelsettingjson';
import {
  BreathParameterData,
  CubismBreath
} from '@framework/effect/cubismbreath';
import { CubismEyeBlink } from '@framework/effect/cubismeyeblink';
import { ICubismModelSetting } from '@framework/icubismmodelsetting';
import { CubismIdHandle } from '@framework/id/cubismid';
import { CubismFramework } from '@framework/live2dcubismframework';
import { CubismMatrix44 } from '@framework/math/cubismmatrix44';
import { CubismUserModel } from '@framework/model/cubismusermodel';
import {
  ACubismMotion,
  BeganMotionCallback,
  FinishedMotionCallback
} from '@framework/motion/acubismmotion';
import { CubismMotion } from '@framework/motion/cubismmotion';
import {
  CubismMotionQueueEntryHandle,
  InvalidMotionQueueEntryHandleValue
} from '@framework/motion/cubismmotionqueuemanager';
import { csmMap } from '@framework/type/csmmap';
import { csmRect } from '@framework/type/csmrectf';
import { csmString } from '@framework/type/csmstring';
import { csmVector } from '@framework/type/csmvector';
import {
  CSM_ASSERT,
  CubismLogError,
  CubismLogInfo
} from '@framework/utils/cubismdebug';

import * as LAppDefine from './lappdefine';
import { LAppPal } from './lapppal';
import { TextureInfo } from './lapptexturemanager';
import { LAppWavFileHandler } from './lappwavfilehandler';
import { CubismMoc } from '@framework/model/cubismmoc';
import { LAppDelegate } from './lappdelegate';
import { LAppSubdelegate } from './lappsubdelegate';

enum LoadStep {
  LoadAssets,
  LoadModel,
  WaitLoadModel,
  LoadExpression,
  WaitLoadExpression,
  LoadPhysics,
  WaitLoadPhysics,
  LoadPose,
  WaitLoadPose,
  SetupEyeBlink,
  SetupBreath,
  LoadUserData,
  WaitLoadUserData,
  SetupEyeBlinkIds,
  SetupLipSyncIds,
  SetupLayout,
  LoadMotion,
  WaitLoadMotion,
  CompleteInitialize,
  CompleteSetupModel,
  LoadTexture,
  WaitLoadTexture,
  CompleteSetup
}

/**
 * ユーザーが実際に使用するモデルの実装クラス<br>
 * モデル生成、機能コンポーネント生成、更新処理とレンダリングの呼び出しを行う。
 */
export class LAppModel extends CubismUserModel {
  // Lip sync
  private _externalLipSyncValue: number = 0;

  /**
   * Set external lip sync value
   */
  public setExternalLipSyncValue(value: number): void {
    this._externalLipSyncValue = value;
  }

  private resolveParameterId(parameterHandle: any): string {
    return parameterHandle?.s || 
           parameterHandle?._str || 
           parameterHandle?._string || 
           parameterHandle?._id || 
           'UNKNOWN';
  }

  // Helper to find similar parameter names
  private findSimilarParameterNames(searchName: string): string[] {
      const similar: string[] = [];
      const paramCount = this._model.getParameterCount();
      
      for (let i = 0; i < paramCount; i++) {
          const paramId = this._model.getParameterId(i);
          const name = this.resolveParameterId(paramId);
          
          if (name.toLowerCase().includes(searchName.toLowerCase()) || 
              searchName.toLowerCase().includes(name.toLowerCase())) {
              similar.push(name);
          }
      }
      
      return similar;
  }

  public getParameterIndex(parameterName: string): number {
    const paramId = CubismFramework.getIdManager().getId(parameterName);
    const index = this._model.getParameterIndex(paramId);
    
    if (index === -1) {
      console.warn(`Parameter not found: ${parameterName}`);
    }
    
    return index;
  }

  public setParameterValueByName(parameterName: string, value: number): boolean {
    console.group(`🎯 [LAppModel] Setting Parameter: ${parameterName}`);
    
    const index = this.getParameterIndex(parameterName);
    if (index >= 0) {
        // Get current value before setting
        const oldValue = this._model.getParameterValueByIndex(index);
        
        // Get parameter range - ADD NULL CHECKS HERE
        const minValue = this._model.getParameterMinimumValue(index) ?? -1.0;
        const maxValue = this._model.getParameterMaximumValue(index) ?? 1.0;
        const defaultValue = this._model.getParameterDefaultValue(index) ?? 0.0;
        
        // Clamp value to valid range
        const clampedValue = Math.max(minValue, Math.min(maxValue, value));
        
        // Set the parameter
        this._model.setParameterValueByIndex(index, clampedValue);
        
        // Get new value to confirm
        const newValue = this._model.getParameterValueByIndex(index);
        
        console.log(`📊 Parameter Details:`);
        console.log(`   Index: ${index}`);
        console.log(`   Range: ${minValue.toFixed(2)} → ${maxValue.toFixed(2)}`);
        console.log(`   Default: ${defaultValue.toFixed(2)}`);
        console.log(`   Requested: ${value.toFixed(3)}`);
        console.log(`   Clamped: ${clampedValue.toFixed(3)}`);
        console.log(`   Old Value: ${oldValue.toFixed(3)}`);
        console.log(`   New Value: ${newValue.toFixed(3)}`);
        console.log(`   Changed: ${Math.abs(oldValue - newValue) > 0.001 ? '✅ YES' : '❌ NO'}`);
        
        console.groupEnd();
        return true;
    } else {
        console.error(`❌ Parameter "${parameterName}" not found`);
        console.groupEnd();
        return false;
    }
}

  public getParameterValueByName(parameterName: string): number {
    const index = this.getParameterIndex(parameterName);
    if (index >= 0) {
      return this._model.getParameterValueByIndex(index);
    }
    console.warn(`Cannot get parameter: ${parameterName} - not found`);
    return 0;
  }

  public setParameterValueByIndex(index: number, value: number): void {
    this._model.setParameterValueByIndex(index, value);
  }

  public setEmotion(parameterName: string, value: number): void {
    this.setParameterValueByName(parameterName, value);
  }

  public getParameterValueByIndex(index: number): number {
    return this._model.getParameterValueByIndex(index);
  }

  /**
   * model3.jsonが置かれたディレクトリとファイルパスからモデルを生成する
   */
  public loadAssets(dir: string, fileName: string): void {
    this._modelHomeDir = dir;

    fetch(`${this._modelHomeDir}${fileName}`)
      .then(response => response.arrayBuffer())
      .then(arrayBuffer => {
        const setting: ICubismModelSetting = new CubismModelSettingJson(
          arrayBuffer,
          arrayBuffer.byteLength
        );

        // ステートを更新
        this._state = LoadStep.LoadModel;

        // 結果を保存
        this.setupModel(setting);
      })
      .catch(error => {
        CubismLogError(`Failed to load file ${this._modelHomeDir}${fileName}`);
      });
  }

  /**
   * model3.jsonからモデルを生成する。
   */
  private setupModel(setting: ICubismModelSetting): void {
    this._updating = true;
    this._initialized = false;

    this._modelSetting = setting;

    // CubismModel
    if (this._modelSetting.getModelFileName() != '') {
      const modelFileName = this._modelSetting.getModelFileName();

      fetch(`${this._modelHomeDir}${modelFileName}`)
        .then(response => {
          if (response.ok) {
            return response.arrayBuffer();
          } else if (response.status >= 400) {
            CubismLogError(
              `Failed to load file ${this._modelHomeDir}${modelFileName}`
            );
            return new ArrayBuffer(0);
          }
        })
        .then(arrayBuffer => {
          this.loadModel(arrayBuffer, this._mocConsistency);
          this._state = LoadStep.LoadExpression;

          // callback
          loadCubismExpression();
        });

      this._state = LoadStep.WaitLoadModel;
    } else {
      LAppPal.printMessage('Model data does not exist.');
    }

    // Expression loading and other setup methods remain the same...
    // [Include all the existing setupModel code here, unchanged]

    // Expression
    const loadCubismExpression = (): void => {
      if (this._modelSetting.getExpressionCount() > 0) {
        const count: number = this._modelSetting.getExpressionCount();

        for (let i = 0; i < count; i++) {
          const expressionName = this._modelSetting.getExpressionName(i);
          const expressionFileName =
            this._modelSetting.getExpressionFileName(i);

          fetch(`${this._modelHomeDir}${expressionFileName}`)
            .then(response => {
              if (response.ok) {
                return response.arrayBuffer();
              } else if (response.status >= 400) {
                CubismLogError(
                  `Failed to load file ${this._modelHomeDir}${expressionFileName}`
                );
                return new ArrayBuffer(0);
              }
            })
            .then(arrayBuffer => {
              const motion: ACubismMotion = this.loadExpression(
                arrayBuffer,
                arrayBuffer.byteLength,
                expressionName
              );

              if (this._expressions.getValue(expressionName) != null) {
                ACubismMotion.delete(
                  this._expressions.getValue(expressionName)
                );
                this._expressions.setValue(expressionName, null);
              }

              this._expressions.setValue(expressionName, motion);
              this._expressionCount++;

              if (this._expressionCount >= count) {
                this._state = LoadStep.LoadPhysics;
                loadCubismPhysics();
              }
            });
        }
        this._state = LoadStep.WaitLoadExpression;
      } else {
        this._state = LoadStep.LoadPhysics;
        loadCubismPhysics();
      }
    };

    // [Include all other loading methods unchanged: loadCubismPhysics, loadCubismPose, etc.]

    // Physics
    const loadCubismPhysics = (): void => {
      if (this._modelSetting.getPhysicsFileName() != '') {
        const physicsFileName = this._modelSetting.getPhysicsFileName();

        fetch(`${this._modelHomeDir}${physicsFileName}`)
          .then(response => {
            if (response.ok) {
              return response.arrayBuffer();
            } else if (response.status >= 400) {
              CubismLogError(
                `Failed to load file ${this._modelHomeDir}${physicsFileName}`
              );
              return new ArrayBuffer(0);
            }
          })
          .then(arrayBuffer => {
            this.loadPhysics(arrayBuffer, arrayBuffer.byteLength);
            this._state = LoadStep.LoadPose;
            loadCubismPose();
          });
        this._state = LoadStep.WaitLoadPhysics;
      } else {
        this._state = LoadStep.LoadPose;
        loadCubismPose();
      }
    };

    // Continue with all other existing setup methods...
    // [Rest of setupModel implementation remains unchanged]
    
    // Pose
    const loadCubismPose = (): void => {
      if (this._modelSetting.getPoseFileName() != '') {
        const poseFileName = this._modelSetting.getPoseFileName();

        fetch(`${this._modelHomeDir}${poseFileName}`)
          .then(response => {
            if (response.ok) {
              return response.arrayBuffer();
            } else if (response.status >= 400) {
              CubismLogError(
                `Failed to load file ${this._modelHomeDir}${poseFileName}`
              );
              return new ArrayBuffer(0);
            }
          })
          .then(arrayBuffer => {
            this.loadPose(arrayBuffer, arrayBuffer.byteLength);
            this._state = LoadStep.SetupEyeBlink;
            setupEyeBlink();
          });
        this._state = LoadStep.WaitLoadPose;
      } else {
        this._state = LoadStep.SetupEyeBlink;
        setupEyeBlink();
      }
    };

    // EyeBlink
    const setupEyeBlink = (): void => {
      if (this._modelSetting.getEyeBlinkParameterCount() > 0) {
        this._eyeBlink = CubismEyeBlink.create(this._modelSetting);
        this._state = LoadStep.SetupBreath;
      }
      setupBreath();
    };

    // Breath
    const setupBreath = (): void => {
      this._breath = CubismBreath.create();

      const breathParameters: csmVector<BreathParameterData> = new csmVector();
      breathParameters.pushBack(
        new BreathParameterData(this._idParamAngleX, 0.0, 15.0, 6.5345, 0.5)
      );
      breathParameters.pushBack(
        new BreathParameterData(this._idParamAngleY, 0.0, 8.0, 3.5345, 0.5)
      );
      breathParameters.pushBack(
        new BreathParameterData(this._idParamAngleZ, 0.0, 10.0, 5.5345, 0.5)
      );
      breathParameters.pushBack(
        new BreathParameterData(this._idParamBodyAngleX, 0.0, 4.0, 15.5345, 0.5)
      );
      breathParameters.pushBack(
        new BreathParameterData(
          CubismFramework.getIdManager().getId(
            CubismDefaultParameterId.ParamBreath
          ),
          0.5,
          0.5,
          3.2345,
          1
        )
      );

      this._breath.setParameters(breathParameters);
      this._state = LoadStep.LoadUserData;
      loadUserData();
    };

    // UserData
    const loadUserData = (): void => {
      if (this._modelSetting.getUserDataFile() != '') {
        const userDataFile = this._modelSetting.getUserDataFile();

        fetch(`${this._modelHomeDir}${userDataFile}`)
          .then(response => {
            if (response.ok) {
              return response.arrayBuffer();
            } else if (response.status >= 400) {
              CubismLogError(
                `Failed to load file ${this._modelHomeDir}${userDataFile}`
              );
              return new ArrayBuffer(0);
            }
          })
          .then(arrayBuffer => {
            this.loadUserData(arrayBuffer, arrayBuffer.byteLength);
            this._state = LoadStep.SetupEyeBlinkIds;
            setupEyeBlinkIds();
          });

        this._state = LoadStep.WaitLoadUserData;
      } else {
        this._state = LoadStep.SetupEyeBlinkIds;
        setupEyeBlinkIds();
      }
    };

    // EyeBlinkIds
    const setupEyeBlinkIds = (): void => {
      const eyeBlinkIdCount: number =
        this._modelSetting.getEyeBlinkParameterCount();

      for (let i = 0; i < eyeBlinkIdCount; ++i) {
        this._eyeBlinkIds.pushBack(
          this._modelSetting.getEyeBlinkParameterId(i)
        );
      }

      this._state = LoadStep.SetupLipSyncIds;
      setupLipSyncIds();
    };

    // LipSyncIds
    const setupLipSyncIds = (): void => {
      const lipSyncIdCount = this._modelSetting.getLipSyncParameterCount();

      for (let i = 0; i < lipSyncIdCount; ++i) {
        this._lipSyncIds.pushBack(this._modelSetting.getLipSyncParameterId(i));
      }
      this._state = LoadStep.SetupLayout;
      setupLayout();
    };

    // Layout
    const setupLayout = (): void => {
      const layout: csmMap<string, number> = new csmMap<string, number>();

      if (this._modelSetting == null || this._modelMatrix == null) {
        CubismLogError('Failed to setupLayout().');
        return;
      }

      this._modelSetting.getLayoutMap(layout);
      this._modelMatrix.setupFromLayout(layout);
      this._modelMatrix.translateRelative(0.0, -0.75); // Manually move model down
      this._state = LoadStep.LoadMotion;
      loadCubismMotion();
    };

    // Motion
    const loadCubismMotion = (): void => {
      this._state = LoadStep.WaitLoadMotion;
      this._model.saveParameters();
      this._allMotionCount = 0;
      this._motionCount = 0;
      const group: string[] = [];

      const motionGroupCount: number = this._modelSetting.getMotionGroupCount();

      for (let i = 0; i < motionGroupCount; i++) {
        group[i] = this._modelSetting.getMotionGroupName(i);
        this._allMotionCount += this._modelSetting.getMotionCount(group[i]);
      }

      for (let i = 0; i < motionGroupCount; i++) {
        this.preLoadMotionGroup(group[i]);
      }

      if (motionGroupCount == 0) {
        this._state = LoadStep.LoadTexture;
        this._motionManager.stopAllMotions();
        this._updating = false;
        this._initialized = true;
        this.createRenderer();
        this.setupTextures();
        this.getRenderer().startUp(this._subdelegate.getGlManager().getGl());
      }
    };
  }

  /**
   * Enhanced update method with emotion system
   */
  public update(): void {
    if (this._state != LoadStep.CompleteSetup) return;

    const deltaTimeSeconds: number = LAppPal.getDeltaTime();
    this._userTimeSeconds += deltaTimeSeconds;

    this._dragManager.update(deltaTimeSeconds);
    this._dragX = this._dragManager.getX();
    this._dragY = this._dragManager.getY();

    let motionUpdated = false;

    this._model.loadParameters();
    if (this._motionManager.isFinished()) {
      this.startRandomMotion(LAppDefine.MotionGroupIdle, LAppDefine.PriorityIdle);
    } else {
      motionUpdated = this._motionManager.updateMotion(this._model, deltaTimeSeconds);
    }
    this._model.saveParameters();

    if (!motionUpdated && this._eyeBlink) {
      this._eyeBlink.updateParameters(this._model, deltaTimeSeconds);
    }

    if (this._expressionManager) {
      this._expressionManager.updateMotion(this._model, deltaTimeSeconds);
    }

    // Basic model parameters
    this._model.addParameterValueById(this._idParamAngleX, this._dragX * 30);
    this._model.addParameterValueById(this._idParamAngleY, this._dragY * 30);
    this._model.addParameterValueById(this._idParamAngleZ, this._dragX * this._dragY * -30);
    this._model.addParameterValueById(this._idParamBodyAngleX, this._dragX * 10);
    this._model.addParameterValueById(this._idParamEyeBallX, this._dragX);
    this._model.addParameterValueById(this._idParamEyeBallY, this._dragY);

    if (this._breath) {
      this._breath.updateParameters(this._model, deltaTimeSeconds);
    }

    if (this._physics) {
      this._physics.evaluate(this._model, deltaTimeSeconds);
    }

    // Enhanced lip sync
    if (this._lipsync) {
      let mouthOpenValue = this._externalLipSyncValue > 0 ? this._externalLipSyncValue : 0;
      
      for (let i = 0; i < this._lipSyncIds.getSize(); ++i) {
        this._model.addParameterValueById(this._lipSyncIds.at(i), mouthOpenValue * 2.0, 2.0
      );
      }
      
      if (this._externalLipSyncValue > 0.1) {
        const widthValue = Math.min(this._externalLipSyncValue * 2.0, 0.8);
        this._model.setParameterValueById(CubismFramework.getIdManager().getId('Param12'), widthValue);
      } else {
        this._model.setParameterValueById(CubismFramework.getIdManager().getId('Param12'), 0);
      }
    }

    if (this._pose) {
      this._pose.updateParameters(this._model, deltaTimeSeconds);
    }

    this._model.update();
  }

  // [Include all other existing methods unchanged: startMotion, startRandomMotion, setExpression, etc.]

  public startMotion(
    group: string,
    no: number,
    priority: number,
    onFinishedMotionHandler?: FinishedMotionCallback,
    onBeganMotionHandler?: BeganMotionCallback
  ): CubismMotionQueueEntryHandle {
    if (priority == LAppDefine.PriorityForce) {
      this._motionManager.setReservePriority(priority);
    } else if (!this._motionManager.reserveMotion(priority)) {
      if (this._debugMode) {
        LAppPal.printMessage("[APP]can't start motion.");
      }
      return InvalidMotionQueueEntryHandleValue;
    }

    const motionFileName = this._modelSetting.getMotionFileName(group, no);
    const name = `${group}_${no}`;
    let motion: CubismMotion = this._motions.getValue(name) as CubismMotion;
    let autoDelete = false;

    if (motion == null) {
      fetch(`${this._modelHomeDir}${motionFileName}`)
        .then(response => {
          if (response.ok) {
            return response.arrayBuffer();
          } else if (response.status >= 400) {
            CubismLogError(
              `Failed to load file ${this._modelHomeDir}${motionFileName}`
            );
            return new ArrayBuffer(0);
          }
        })
        .then(arrayBuffer => {
          motion = this.loadMotion(
            arrayBuffer,
            arrayBuffer.byteLength,
            null,
            onFinishedMotionHandler,
            onBeganMotionHandler,
            this._modelSetting,
            group,
            no,
            this._motionConsistency
          );
        });

      if (motion) {
        motion.setEffectIds(this._eyeBlinkIds, this._lipSyncIds);
        autoDelete = true;
      } else {
        CubismLogError("Can't start motion {0} .", motionFileName);
        this._motionManager.setReservePriority(LAppDefine.PriorityNone);
        return InvalidMotionQueueEntryHandleValue;
      }
    } else {
      motion.setBeganMotionHandler(onBeganMotionHandler);
      motion.setFinishedMotionHandler(onFinishedMotionHandler);
    }

    const voice = this._modelSetting.getMotionSoundFileName(group, no);
    if (voice.localeCompare('') != 0) {
      let path = voice;
      path = this._modelHomeDir + path;
      this._wavFileHandler.start(path);
    }

    if (this._debugMode) {
      LAppPal.printMessage(`[APP]start motion: [${group}_${no}]`);
    }
    return this._motionManager.startMotionPriority(
      motion,
      autoDelete,
      priority
    );
  }

  public startRandomMotion(
    group: string,
    priority: number,
    onFinishedMotionHandler?: FinishedMotionCallback,
    onBeganMotionHandler?: BeganMotionCallback
  ): CubismMotionQueueEntryHandle {
    if (this._modelSetting.getMotionCount(group) == 0) {
      return InvalidMotionQueueEntryHandleValue;
    }

    const no: number = Math.floor(
      Math.random() * this._modelSetting.getMotionCount(group)
    );

    return this.startMotion(
      group,
      no,
      priority,
      onFinishedMotionHandler,
      onBeganMotionHandler
    );
  }

  public setExpression(expressionId: string): void {
    const motion: ACubismMotion = this._expressions.getValue(expressionId);

    if (this._debugMode) {
      LAppPal.printMessage(`[APP]expression: [${expressionId}]`);
    }

    if (motion != null) {
      this._expressionManager.startMotion(motion, false);
    } else {
      if (this._debugMode) {
        LAppPal.printMessage(`[APP]expression[${expressionId}] is null`);
      }
    }
  }

  public setRandomExpression(): void {
    if (this._expressions.getSize() == 0) {
      return;
    }

    const no: number = Math.floor(Math.random() * this._expressions.getSize());

    for (let i = 0; i < this._expressions.getSize(); i++) {
      if (i == no) {
        const name: string = this._expressions._keyValues[i].first;
        this.setExpression(name);
        return;
      }
    }
  }

  /**
   * Starts an expression by loading it directly from its file path.
   * @param expressionFile The file path of the .exp3.json file.
   */
  public startExpressionFromFile(expressionFile: string): void {
    const expressionId = expressionFile; // Use file path as a unique ID

    if (this._debugMode) {
      LAppPal.printMessage(`[APP]expression: [${expressionId}]`);
    }

    // Check if the expression is already cached
    let motion: ACubismMotion = this._expressions.getValue(expressionId);

    if (motion != null) {
      // Expression is cached, play it
      this._expressionManager.startMotion(motion, false);
    } else {
      // Expression not cached, load it
      const path = this._modelHomeDir + expressionFile;
      fetch(path)
        .then(response => {
          if (!response.ok) throw new Error(`Failed to load expression: ${path}`);
          return response.arrayBuffer();
        })
        .then(arrayBuffer => {
          const newMotion = this.loadExpression(
            arrayBuffer,
            arrayBuffer.byteLength,
            expressionId
          );
          this._expressions.setValue(expressionId, newMotion); // Cache it
          this._expressionManager.startMotion(newMotion, false);
        })
        .catch(error => {
          CubismLogError(error);
          if (this._debugMode) {
            LAppPal.printMessage(`[APP]expression[${expressionId}] failed to load.`);
          }
        });
    }
  }

  /**
   * Starts a motion by loading it directly from its file path.
   * @param motionFile The file path of the .motion3.json file.
   * @param priority The priority to play the motion with.
   */
  public startMotionByFile(
    motionFile: string,
    priority: number
  ): CubismMotionQueueEntryHandle {
    const motionId = motionFile; // Use file path as a unique ID

    if (priority == LAppDefine.PriorityForce) {
      this._motionManager.setReservePriority(priority);
    } else if (!this._motionManager.reserveMotion(priority)) {
      if (this._debugMode) {
        LAppPal.printMessage("[APP]can't start motion.");
      }
      return InvalidMotionQueueEntryHandleValue;
    }

    // Check if the motion is already cached
    let motion: CubismMotion = this._motions.getValue(motionId) as CubismMotion;

    if (motion != null) {
      // Motion is cached, play it
      if (this._debugMode) {
        LAppPal.printMessage(`[APP]start motion: [${motionId}]`);
      }
      return this._motionManager.startMotionPriority(motion, false, priority);
    } else {
      // Motion not cached, load it
      const path = this._modelHomeDir + motionFile;
      fetch(path)
        .then(response => {
          if (!response.ok) throw new Error(`Failed to load motion: ${path}`);
          return response.arrayBuffer();
        })
        .then(arrayBuffer => {
          const newMotion = this.loadMotion(
            arrayBuffer,
            arrayBuffer.byteLength,
            motionId
          );
          
          if (newMotion) {
            newMotion.setEffectIds(this._eyeBlinkIds, this._lipSyncIds);
            this._motions.setValue(motionId, newMotion); // Cache it

            if (this._debugMode) {
              LAppPal.printMessage(`[APP]start motion: [${motionId}]`);
            }
            this._motionManager.startMotionPriority(newMotion, false, priority);
          } else {
             this._motionManager.setReservePriority(LAppDefine.PriorityNone);
          }
        })
        .catch(error => {
            CubismLogError(error);
            this._motionManager.setReservePriority(LAppDefine.PriorityNone);
        });
        
      return InvalidMotionQueueEntryHandleValue; // Motion is loading asynchronously
    }
  }

  public motionEventFired(eventValue: csmString): void {
    CubismLogInfo('{0} is fired on LAppModel!!', eventValue.s);
  }

  public hitTest(hitArenaName: string, x: number, y: number): boolean {
    if (this._opacity < 1) {
      return false;
    }

    const count: number = this._modelSetting.getHitAreasCount();

    for (let i = 0; i < count; i++) {
      if (this._modelSetting.getHitAreaName(i) == hitArenaName) {
        const drawId: CubismIdHandle = this._modelSetting.getHitAreaId(i);
        return this.isHit(drawId, x, y);
      }
    }

    return false;
  }

  // [Include all remaining existing methods: setupTextures, reloadRenderer, preLoadMotionGroup, etc.]

  private setupTextures(): void {
    const usePremultiply = true;

    if (this._state == LoadStep.LoadTexture) {
      const textureCount: number = this._modelSetting.getTextureCount();

      for (
        let modelTextureNumber = 0;
        modelTextureNumber < textureCount;
        modelTextureNumber++
      ) {
        if (this._modelSetting.getTextureFileName(modelTextureNumber) == '') {
          console.log('getTextureFileName null');
          continue;
        }

        let texturePath =
          this._modelSetting.getTextureFileName(modelTextureNumber);
        texturePath = this._modelHomeDir + texturePath;

        const onLoad = (textureInfo: TextureInfo): void => {
          this.getRenderer().bindTexture(modelTextureNumber, textureInfo.id);
          this._textureCount++;

          if (this._textureCount >= textureCount) {
            this._state = LoadStep.CompleteSetup;
          }
        };

        this._subdelegate
          .getTextureManager()
          .createTextureFromPngFile(texturePath, usePremultiply, onLoad);
        this.getRenderer().setIsPremultipliedAlpha(usePremultiply);
      }

      this._state = LoadStep.WaitLoadTexture;
    }
  }

  public reloadRenderer(): void {
    this.deleteRenderer();
    this.createRenderer();
    this.setupTextures();
  }

  public preLoadMotionGroup(group: string): void {
    for (let i = 0; i < this._modelSetting.getMotionCount(group); i++) {
      const motionFileName = this._modelSetting.getMotionFileName(group, i);
      const name = `${group}_${i}`;
      
      if (this._debugMode) {
        LAppPal.printMessage(
          `[APP]load motion: ${motionFileName} => [${name}]`
        );
      }

      fetch(`${this._modelHomeDir}${motionFileName}`)
        .then(response => {
          if (response.ok) {
            return response.arrayBuffer();
          } else if (response.status >= 400) {
            CubismLogError(
              `Failed to load file ${this._modelHomeDir}${motionFileName}`
            );
            return new ArrayBuffer(0);
          }
        })
        .then(arrayBuffer => {
          const tmpMotion: CubismMotion = this.loadMotion(
            arrayBuffer,
            arrayBuffer.byteLength,
            name,
            null,
            null,
            this._modelSetting,
            group,
            i,
            this._motionConsistency
          );

          if (tmpMotion != null) {
            tmpMotion.setEffectIds(this._eyeBlinkIds, this._lipSyncIds);

            if (this._motions.getValue(name) != null) {
              ACubismMotion.delete(this._motions.getValue(name));
            }

            this._motions.setValue(name, tmpMotion);
            this._motionCount++;
          } else {
            this._allMotionCount--;
          }

          if (this._motionCount >= this._allMotionCount) {
            this._state = LoadStep.LoadTexture;
            this._motionManager.stopAllMotions();
            this._updating = false;
            this._initialized = true;
            this.createRenderer();
            this.setupTextures();
            this.getRenderer().startUp(
              this._subdelegate.getGlManager().getGl()
            );
          }
        });
    }
  }

  public releaseMotions(): void {
    this._motions.clear();
  }

  public releaseExpressions(): void {
    this._expressions.clear();
  }

  public doDraw(): void {
    if (this._model == null) return;

    const canvas = this._subdelegate.getCanvas();
    const viewport: number[] = [0, 0, canvas.width, canvas.height];

    this.getRenderer().setRenderState(
      this._subdelegate.getFrameBuffer(),
      viewport
    );
    this.getRenderer().drawModel();
  }

  public draw(matrix: CubismMatrix44): void {
    if (this._model == null) {
      return;
    }

    if (this._state == LoadStep.CompleteSetup) {
      matrix.multiplyByMatrix(this._modelMatrix);
      this.getRenderer().setMvpMatrix(matrix);
      this.doDraw();
    }
  }

  public async hasMocConsistencyFromFile() {
    CSM_ASSERT(this._modelSetting.getModelFileName().localeCompare(``));

    if (this._modelSetting.getModelFileName() != '') {
      const modelFileName = this._modelSetting.getModelFileName();
      const response = await fetch(`${this._modelHomeDir}${modelFileName}`);
      const arrayBuffer = await response.arrayBuffer();

      this._consistency = CubismMoc.hasMocConsistency(arrayBuffer);

      if (!this._consistency) {
        CubismLogInfo('Inconsistent MOC3.');
      } else {
        CubismLogInfo('Consistent MOC3.');
      }

      return this._consistency;
    } else {
      LAppPal.printMessage('Model data does not exist.');
    }
  }

  public setSubdelegate(subdelegate: LAppSubdelegate): void {
    this._subdelegate = subdelegate;
  }

  /**
   * Constructor
   */
  public constructor() {
    super();

    this._modelSetting = null;
    this._modelHomeDir = null;
    this._userTimeSeconds = 0.0;

    this._eyeBlinkIds = new csmVector<CubismIdHandle>();
    this._lipSyncIds = new csmVector<CubismIdHandle>();

    this._motions = new csmMap<string, ACubismMotion>();
    this._expressions = new csmMap<string, ACubismMotion>();

    this._hitArea = new csmVector<csmRect>();
    this._userArea = new csmVector<csmRect>();

    this._idParamAngleX = CubismFramework.getIdManager().getId(
      CubismDefaultParameterId.ParamAngleX
    );
    this._idParamAngleY = CubismFramework.getIdManager().getId(
      CubismDefaultParameterId.ParamAngleY
    );
    this._idParamAngleZ = CubismFramework.getIdManager().getId(
      CubismDefaultParameterId.ParamAngleZ
    );
    this._idParamEyeBallX = CubismFramework.getIdManager().getId(
      CubismDefaultParameterId.ParamEyeBallX
    );
    this._idParamEyeBallY = CubismFramework.getIdManager().getId(
      CubismDefaultParameterId.ParamEyeBallY
    );
    this._idParamBodyAngleX = CubismFramework.getIdManager().getId(
      CubismDefaultParameterId.ParamBodyAngleX
    );

    if (LAppDefine.MOCConsistencyValidationEnable) {
      this._mocConsistency = true;
    }

    if (LAppDefine.MotionConsistencyValidationEnable) {
      this._motionConsistency = true;
    }

    this._state = LoadStep.LoadAssets;
    this._expressionCount = 0;
    this._textureCount = 0;
    this._motionCount = 0;
    this._allMotionCount = 0;
    this._wavFileHandler = new LAppWavFileHandler();
    this._consistency = false;
  }

  public debugParameters(): void {
  console.log("=== Model Parameters Debug (Enhanced) ===");
  const parameterCount = this._model.getParameterCount();
  console.log(`Total parameters: ${parameterCount}`);
  
  for (let i = 0; i < parameterCount; i++) {
    const paramId = this._model.getParameterId(i);
    const paramName = this.resolveParameterId(paramId);
    
    const currentValue = this._model.getParameterValueByIndex(i);
    const minValue = this._model.getParameterMinimumValue(i);
    const maxValue = this._model.getParameterMaximumValue(i);
    
    console.log(`[${i}] "${paramName}": ${currentValue} (range: ${minValue} to ${maxValue})`);
    
    // Highlight key parameters we know work
    if (i === 26 || i === 34 || i === 78 || i === 76) {
      console.log(`🎯 KEY PARAMETER [${i}]: "${paramName}" = ${currentValue}`);
      console.log(`Raw paramId object for index ${i}:`, paramId);
    }
  }
  console.log("=== End Enhanced Debug ===");
}

  private _subdelegate: LAppSubdelegate;
  _modelSetting: ICubismModelSetting;
  _modelHomeDir: string;
  _userTimeSeconds: number;
  _eyeBlinkIds: csmVector<CubismIdHandle>;
  _lipSyncIds: csmVector<CubismIdHandle>;
  _motions: csmMap<string, ACubismMotion>;
  _expressions: csmMap<string, ACubismMotion>;
  _hitArea: csmVector<csmRect>;
  _userArea: csmVector<csmRect>;
  _idParamAngleX: CubismIdHandle;
  _idParamAngleY: CubismIdHandle;
  _idParamAngleZ: CubismIdHandle;
  _idParamEyeBallX: CubismIdHandle;
  _idParamEyeBallY: CubismIdHandle;
  _idParamBodyAngleX: CubismIdHandle;
  _state: LoadStep;
  _expressionCount: number;
  _textureCount: number;
  _motionCount: number;
  _allMotionCount: number;
  _wavFileHandler: LAppWavFileHandler;
  _consistency: boolean;
}