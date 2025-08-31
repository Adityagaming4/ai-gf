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

// Emotion system interfaces and types
interface EmotionState {
  intensity: number;
  targetIntensity: number;
  fadeSpeed: number;
  duration?: number;
  startTime?: number;
}

interface EmotionMapping {
  paramName: string;
  minValue: number;
  maxValue: number;
  defaultValue: number;
}

// Emotion definitions based on Lisette model parameters
const EMOTION_MAPPINGS: { [key: string]: EmotionMapping[] } = {
  happy: [
    { paramName: 'ParamMouthForm', minValue: 0.5, maxValue: 1.0, defaultValue: 0 },
    { paramName: 'ParamEyeLSmile', minValue: 0.3, maxValue: 1.0, defaultValue: 0 },
    { paramName: 'ParamEyeRSmile', minValue: 0.3, maxValue: 1.0, defaultValue: 0 },
    { paramName: 'ParamCheek', minValue: 0.2, maxValue: 0.8, defaultValue: 0 }
  ],
  sad: [
    { paramName: 'ParamSad', minValue: 0.5, maxValue: 1.0, defaultValue: 0 },
    { paramName: 'ParamBrowLY', minValue: -0.5, maxValue: -1.0, defaultValue: 0 },
    { paramName: 'ParamBrowRY', minValue: -0.5, maxValue: -1.0, defaultValue: 0 },
    { paramName: 'ParamTear', minValue: 0.3, maxValue: 1.0, defaultValue: 0 },
    { paramName: 'ParamMouthForm', minValue: -0.5, maxValue: -1.0, defaultValue: 0 }
  ],
  angry: [
    { paramName: 'ParamAngry', minValue: 0.5, maxValue: 1.0, defaultValue: 0 },
    { paramName: 'ParamBrowLForm', minValue: 0.5, maxValue: 1.0, defaultValue: 0 },
    { paramName: 'ParamBrowRForm', minValue: 0.5, maxValue: 1.0, defaultValue: 0 },
    { paramName: 'ParamMouthForm', minValue: -0.3, maxValue: -0.8, defaultValue: 0 }
  ],
  surprised: [
    { paramName: 'ParamEyeLOpen', minValue: 1.2, maxValue: 1.5, defaultValue: 1 },
    { paramName: 'ParamEyeROpen', minValue: 1.2, maxValue: 1.5, defaultValue: 1 },
    { paramName: 'ParamMouthOpenY', minValue: 0.5, maxValue: 1.0, defaultValue: 0 },
    { paramName: 'ParamBrowLY', minValue: 0.3, maxValue: 0.8, defaultValue: 0 },
    { paramName: 'ParamBrowRY', minValue: 0.3, maxValue: 0.8, defaultValue: 0 }
  ],
  neutral: [
    { paramName: 'ParamMouthForm', minValue: 0, maxValue: 0, defaultValue: 0 },
    { paramName: 'ParamEyeLSmile', minValue: 0, maxValue: 0, defaultValue: 0 },
    { paramName: 'ParamEyeRSmile', minValue: 0, maxValue: 0, defaultValue: 0 }
  ],
  excited: [
    { paramName: 'ParamFrenzy', minValue: 0.3, maxValue: 0.8, defaultValue: 0 },
    { paramName: 'ParamEyeLOpen', minValue: 1.1, maxValue: 1.3, defaultValue: 1 },
    { paramName: 'ParamEyeROpen', minValue: 1.1, maxValue: 1.3, defaultValue: 1 },
    { paramName: 'ParamMouthForm', minValue: 0.3, maxValue: 0.7, defaultValue: 0 }
  ]
};

/**
 * ユーザーが実際に使用するモデルの実装クラス<br>
 * モデル生成、機能コンポーネント生成、更新処理とレンダリングの呼び出しを行う。
 */
export class LAppModel extends CubismUserModel {
  // Enhanced emotion properties
  private _emotionStates: Map<string, EmotionState> = new Map();
  private _currentEmotion: string = 'neutral';
  private _emotionBlendMode: 'replace' | 'additive' = 'replace';
  private _globalEmotionIntensity: number = 1.0;
  private _emotionParameterIds: Map<string, CubismIdHandle> = new Map();
  private _activeEmotions: Map<string, number> = new Map();

  // Lip sync
  private _externalLipSyncValue: number = 0;

  // Emotion transition settings
  private _defaultFadeSpeed: number = 0.05;
  private _fastFadeSpeed: number = 0.15;
  private _slowFadeSpeed: number = 0.02;

  /**
   * Set external lip sync value
   */
  public setExternalLipSyncValue(value: number): void {
    this._externalLipSyncValue = value;
  }

  /**
   * Set a single emotion with intensity
   */
  // Enhanced setEmotion method with better debugging
  public setEmotion(param: string, value: number): void {
    console.log(`setEmotion called: ${param} = ${value}`);
    
    // Clamp value to reasonable range
    const clampedValue = Math.max(-2, Math.min(2, value));
    if (clampedValue !== value) {
      console.log(`Clamped ${param} from ${value} to ${clampedValue}`);
    }
    
    this.setParameterValueByName(param, clampedValue);
    this._activeEmotions.set(param, clampedValue);
  }

  /**
   * Set multiple emotions simultaneously
   */
  public setEmotions(emotions: Map<string, number>): void {
    emotions.forEach((intensity, emotion) => {
      this.setEmotion(emotion, intensity);
    });
  }

  /**
   * Transition to a new emotion smoothly
   */
  public transitionToEmotion(emotion: string, intensity: number = 1.0, fadeSpeed?: number): void {
    // Fade out current emotions
    this._emotionStates.forEach((state, currentEmotion) => {
      if (currentEmotion !== emotion && state.targetIntensity > 0) {
        state.targetIntensity = 0;
        state.fadeSpeed = fadeSpeed || this._fastFadeSpeed;
      }
    });

    // Fade in new emotion
    this.setEmotion(emotion, intensity);
  }

  /**
   * Clear all emotions and return to neutral
   */
  public clearEmotions(fadeSpeed?: number): void {
    this._emotionStates.forEach((state) => {
      state.targetIntensity = 0;
      state.fadeSpeed = fadeSpeed || this._defaultFadeSpeed;
    });
    this._currentEmotion = 'neutral';
  }

  /**
   * Get current emotion state
   */
  public getCurrentEmotion(): string {
    return this._currentEmotion;
  }

  /**
   * Get emotion intensity
   */
  public getEmotionIntensity(emotion: string): number {
    return this._emotionStates.get(emotion)?.intensity || 0;
  }

  /**
   * Set global emotion intensity multiplier
   */
  public setGlobalEmotionIntensity(intensity: number): void {
    this._globalEmotionIntensity = Math.max(0, Math.min(1, intensity));
  }

  public getParameterIndex(parameterName: string): number {
  // Try to find parameter by name using the correct structure
  for (let i = 0; i < this._model.getParameterCount(); i++) {
    const paramId = this._model.getParameterId(i);
    // Access the real parameter name via _id.s
    if ((paramId as any)._id && (paramId as any)._id.s === parameterName) {
      return i;
    }
  }
  
  // If not found, try using ID manager as fallback
  const paramId = CubismFramework.getIdManager().getId(parameterName);
  const index = this._model.getParameterIndex(paramId);
  
  if (index === -1) {
    console.warn(`Parameter not found: ${parameterName}`);
  }
  
  return index;
}

  public setParameterValueByName(parameterName: string, value: number): void {
    const index = this.getParameterIndex(parameterName);
    if (index >= 0) {
      console.log(`Setting ${parameterName} (index ${index}) to ${value}`);
      this._model.setParameterValueByIndex(index, value);
    } else {
      console.warn(`Cannot set parameter: ${parameterName} - not found`);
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

  public getParameterValueByIndex(index: number): number {
    return this._model.getParameterValueByIndex(index);
  }

  /**
   * Set emotion blend mode
   */
  public setEmotionBlendMode(mode: 'replace' | 'additive'): void {
    this._emotionBlendMode = mode;
  }

  /**
   * Initialize emotion parameter IDs
   */
  private initializeEmotionParameters(): void {
    // Get all unique parameter names from emotion mappings
    const allParams = new Set<string>();
    Object.values(EMOTION_MAPPINGS).forEach(mappings => {
      mappings.forEach(mapping => allParams.add(mapping.paramName));
    });

    // Create ID handles for all emotion parameters
    allParams.forEach(paramName => {
      const id = CubismFramework.getIdManager().getId(paramName);
      this._emotionParameterIds.set(paramName, id);
    });

    if (this._debugMode) {
      LAppPal.printMessage(`[EMOTION] Initialized ${allParams.size} emotion parameters`);
    }
  }

  /**
   * Update emotion system
   */
  private updateEmotions(deltaTimeSeconds: number): void {
    if (this._emotionStates.size === 0) return;

    const currentTime = performance.now() / 1000;
    const emotionsToRemove: string[] = [];

    // Update emotion states
    this._emotionStates.forEach((state, emotion) => {
      // Check duration
      if (state.duration && state.startTime && (currentTime - state.startTime) >= state.duration) {
        state.targetIntensity = 0;
      }

      // Update intensity towards target
      const diff = state.targetIntensity - state.intensity;
      if (Math.abs(diff) > 0.001) {
        state.intensity += diff * state.fadeSpeed;
        
        // Clamp to valid range
        state.intensity = Math.max(0, Math.min(1, state.intensity));
      } else {
        state.intensity = state.targetIntensity;
      }

      // Mark for removal if faded out
      if (state.intensity <= 0.001 && state.targetIntensity <= 0) {
        emotionsToRemove.push(emotion);
      }
    });

    // Remove faded emotions
    emotionsToRemove.forEach(emotion => {
      this._emotionStates.delete(emotion);
    });

    // Apply emotions to model parameters
    this.applyEmotionsToModel();
  }

  /**
   * Apply current emotion states to model parameters
   */
  private applyEmotionsToModel(): void {
    // Reset parameters to defaults first if using replace mode
    if (this._emotionBlendMode === 'replace') {
      this.resetEmotionParameters();
    }

    // Apply each active emotion
    this._emotionStates.forEach((state, emotion) => {
      if (state.intensity > 0.001) {
        this.applyEmotionToModel(emotion, state.intensity);
      }
    });
  }

  /**
   * Reset emotion parameters to their default values
   */
  private resetEmotionParameters(): void {
    const resetParams = new Set<string>();
    
    // Collect all parameters that need resetting
    Object.values(EMOTION_MAPPINGS).forEach(mappings => {
      mappings.forEach(mapping => resetParams.add(mapping.paramName));
    });

    // Reset each parameter to its default value
    resetParams.forEach(paramName => {
      const id = this._emotionParameterIds.get(paramName);
      if (id) {
        // Find the default value from any emotion mapping
        let defaultValue = 0;
        Object.values(EMOTION_MAPPINGS).forEach(mappings => {
          const mapping = mappings.find(m => m.paramName === paramName);
          if (mapping) {
            defaultValue = mapping.defaultValue;
          }
        });
        this._model.setParameterValueById(id, defaultValue);
      }
    });
  }

  /**
   * Apply a specific emotion to the model
   */
  private applyEmotionToModel(emotion: string, intensity: number): void {
    const mappings = EMOTION_MAPPINGS[emotion];
    if (!mappings) return;

    const effectiveIntensity = intensity * this._globalEmotionIntensity;

    mappings.forEach(mapping => {
      const id = this._emotionParameterIds.get(mapping.paramName);
      if (!id) return;

      // Calculate target value based on intensity
      const range = mapping.maxValue - mapping.minValue;
      let targetValue = mapping.minValue + (range * effectiveIntensity);
      
      // Apply the value
      if (this._emotionBlendMode === 'additive') {
        const currentValue = this._model.getParameterValueById(id);
        this._model.setParameterValueById(id, currentValue + targetValue);
      } else {
        this._model.setParameterValueById(id, targetValue);
      }
    });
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

          // Initialize emotion system after model is loaded
          this.initializeEmotionParameters();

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
        this._model.addParameterValueById(this._lipSyncIds.at(i), mouthOpenValue * 1.5, 0.8);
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

    // Update emotion system
    this.updateEmotions(deltaTimeSeconds);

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
    let paramName = `Unknown_${i}`;
    
    try {
      if (paramId) {
        // Method 1: Try accessing the 's' property with type casting
        if ((paramId as any).s && typeof (paramId as any).s === 'string') {
          paramName = (paramId as any).s;
        }
        // Method 2: Try accessing _str property
        else if ((paramId as any)._str && typeof (paramId as any)._str === 'string') {
          paramName = (paramId as any)._str;
        }
        // Method 3: Try accessing _string property
        else if ((paramId as any)._string && typeof (paramId as any)._string === 'string') {
          paramName = (paramId as any)._string;
        }
        // Method 4: Try accessing id property
        else if ((paramId as any).id && typeof (paramId as any).id === 'string') {
          paramName = (paramId as any).id;
        }
        // Method 5: Try JSON stringify to see the object structure
        else {
          try {
            const jsonStr = JSON.stringify(paramId);
            console.log(`Parameter ${i} object structure:`, jsonStr);
            
            const parsed = JSON.parse(jsonStr);
            if (parsed.s) paramName = parsed.s;
            else if (parsed._str) paramName = parsed._str;
            else if (parsed._string) paramName = parsed._string;
            else if (parsed.id) paramName = parsed.id;
          } catch (jsonError) {
            console.log(`Parameter ${i} cannot be JSON stringified`);
          }
        }
        
        // Method 6: Try Object.keys to see available properties
        if (paramName === `Unknown_${i}`) {
          const keys = Object.keys(paramId);
          console.log(`Parameter ${i} available keys:`, keys);
          
          for (const key of keys) {
            const value = (paramId as any)[key];
            if (typeof value === 'string' && value.length > 0) {
              paramName = value;
              console.log(`Found parameter name via key '${key}': ${paramName}`);
              break;
            }
          }
        }
      }
    } catch (error) {
      console.log(`Error extracting parameter ${i} name:`, error);
      paramName = `Error_${i}`;
    }
    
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
