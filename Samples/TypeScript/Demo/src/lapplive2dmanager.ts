/**
 * Copyright(c) Live2D Inc. All rights reserved.
 *
 * Use of this source code is governed by the Live2D Open Software license
 * that can be found at [https://www.live2d.com/eula/live2d-open-software-license-agreement_en.html](https://www.live2d.com/eula/live2d-open-software-license-agreement_en.html).
 */

import { CubismMatrix44 } from '@framework/math/cubismmatrix44';
import { ACubismMotion } from '@framework/motion/acubismmotion';
import { csmVector } from '@framework/type/csmvector';

import * as LAppDefine from './lappdefine';
import { LAppModel } from './lappmodel';
import { LAppPal } from './lapppal';
import { LAppSubdelegate } from './lappsubdelegate';
import { currentLipSyncAnalyzer } from './voice-synthesis';

import { EmotionAnalyzer, EmotionResult } from './emotionAnalyzer';
import { EmotionSync, EmotionAction } from './emotionSync';

/**
 * サンプルアプリケーションにおいてCubismModelを管理するクラス
 * モデル生成と破棄、タップイベントの処理、モデル切り替えを行う。
 */
export class LAppLive2DManager {
  private emotionAnalyzer: EmotionAnalyzer;
  private emotionSync: EmotionSync;

  /**
   * 現在のシーンで保持しているすべてのモデルを解放する
   */
  private releaseAllModel(): void {
    this._models.clear();
  }

  /**
   * 画面をドラッグした時の処理
   *
   * @param x 画面のX座標
   * @param y 画面のY座標
   */
  public onDrag(x: number, y: number): void {
    const model: LAppModel = this._models.at(0);
    if (model) {
      model.setDragging(x, y);
    }
  }

  /**
   * 画面をタップした時の処理
   *
   * @param x 画面のX座標
   * @param y 画面のY座標
   */
  public onTap(x: number, y: number): void {
    if (LAppDefine.DebugLogEnable) {
      LAppPal.printMessage(
        `[APP]tap point: {x: ${x.toFixed(2)} y: ${y.toFixed(2)}}`
      );
    }

    const model: LAppModel = this._models.at(0);

    if (model.hitTest(LAppDefine.HitAreaNameHead, x, y)) {
      if (LAppDefine.DebugLogEnable) {
        LAppPal.printMessage(`[APP]hit area: [${LAppDefine.HitAreaNameHead}]`);
      }
      model.setRandomExpression();
    } else if (model.hitTest(LAppDefine.HitAreaNameBody, x, y)) {
      if (LAppDefine.DebugLogEnable) {
        LAppPal.printMessage(`[APP]hit area: [${LAppDefine.HitAreaNameBody}]`);
      }
      model.startRandomMotion(
        LAppDefine.MotionGroupTapBody,
        LAppDefine.PriorityNormal,
        this.finishedMotion,
        this.beganMotion
      );
    }
  }

  /**
   * 画面を更新するときの処理
   * モデルの更新処理及び描画処理を行う
   */
  public onUpdate(): void {
    const deltaTimeSeconds: number = LAppPal.getDeltaTime();
    const { width, height } = this._subdelegate.getCanvas();
    const projection = new CubismMatrix44();
    const model = this._models.at(0);

    if (!model) return;

    if (model.getModel()) {
      if (model.getModel().getCanvasWidth() > 1.0 && width < height) {
        model.getModelMatrix().setWidth(2.0);
        projection.scale(1.0, width / height);
      } else {
        projection.scale(height / width, 1.0);
      }

      if (this._viewMatrix != null) {
        projection.multiplyByMatrix(this._viewMatrix);
      }
    }

    // Enhanced lip sync with WIDE mouth support
    if (currentLipSyncAnalyzer) {
      const volume = currentLipSyncAnalyzer.getVolume();
      const width = currentLipSyncAnalyzer.getMouthWidth(); // Use the new method
      
      // Use the higher of volume or width for maximum mouth opening
      const maxValue = Math.max(volume, width);
      model.setExternalLipSyncValue(maxValue);
    } else {
      model.setExternalLipSyncValue(0);
    }

    model.update();
    model.draw(projection);
  }

  /**
   * Processes the text from the AI, analyzes the emotion, and triggers the corresponding action.
   * @param text The text response from the AI.
   */
  public processTextEmotion(text: string): void {
    const emotionResult = this.emotionAnalyzer.analyzeEmotion(text);
    const model = this._models.at(0);

    if (!model) {
      console.error('❌ No model available to apply emotion.');
      return;
    }

    let action: EmotionAction | null = null;
    if (emotionResult.confidence > 0.1) { // Threshold for emotion detection
      action = this.emotionSync.getEmotionAction(emotionResult);
    }

    // If no specific emotion is detected, or on error, reset to neutral.
    if (!action) {
      action = this.emotionSync.getNeutralAction();
    }
    
    this.applyEmotionAction(action);
  }

  /**
   * Applies the emotion action (expression and motion) to the model.
   * @param action The EmotionAction containing the file paths for the expression and motion.
   */
  public applyEmotionAction(action: EmotionAction): void {
    if (!action) return;

    const model = this._models.at(0);
    if (!model) {
      console.error('❌ No model available for emotion action.');
      return;
    }

    console.group(`🎬 [LAppManager] Applying Emotion Action`);
    console.log(`Emotion: ${this.emotionSync.getCurrentEmotion()}`);
    console.log(`Expression: ${action.expressionFile}`);
    console.log(`Idle Motion: ${action.idleMotionFile}`);

    // Set the expression
    if (action.expressionFile) {
      model.startExpressionFromFile(action.expressionFile);
    }

    // Set the corresponding idle motion
    if (action.idleMotionFile) {
      model.startMotionByFile(action.idleMotionFile, LAppDefine.PriorityIdle);
    }
    
    console.groupEnd();
  }

  public setNeutralExpression(): void {
    console.log('😐 [LAppManager] Resetting to neutral expression.');
    const neutralAction = this.emotionSync.getNeutralAction();
    if (neutralAction) {
      this.applyEmotionAction(neutralAction);
    }
  }

  public testEmotion(emotionName: string): void {
    console.log(`[APP] Testing emotion: ${emotionName}`);
    const emotionResult: EmotionResult = {
        emotion: emotionName,
        confidence: 0.9,
        intensity: 0.8
    };
    
    const action = this.emotionSync.getEmotionAction(emotionResult);
    if (action) {
        this.applyEmotionAction(action);
    } else {
        console.warn(`[APP] No action found for test emotion: ${emotionName}`);
    }
  }

  /**
   * 次のシーンに切りかえる
   * サンプルアプリケーションではモデルセットの切り替えを行う。
   */
  public nextScene(): void {
    const no: number = (this._sceneIndex + 1) % LAppDefine.ModelDirSize;
    this.changeScene(no);
  }

  /**
   * シーンを切り替える
   * サンプルアプリケーションではモデルセットの切り替えを行う。
   * @param index
   */
  private changeScene(index: number): void {
    this._sceneIndex = index;

    if (LAppDefine.DebugLogEnable) {
      LAppPal.printMessage(`[APP]model index: ${this._sceneIndex}`);
    }

    // ModelDir[]に保持したディレクトリ名から
    // model3.jsonのパスを決定する。
    // ディレクトリ名とmodel3.jsonの名前を一致させておくこと。
    const model: string = LAppDefine.ModelDir[index];
    const modelPath: string = LAppDefine.ResourcesPath + model + '/';
    let modelJsonName: string = LAppDefine.ModelDir[index];
    modelJsonName += '.model3.json';

    this.releaseAllModel();
    const instance = new LAppModel();
    instance.setSubdelegate(this._subdelegate);
    instance.loadAssets(modelPath, modelJsonName);
    this._models.pushBack(instance);
  }

  public setViewMatrix(m: CubismMatrix44) {
    for (let i = 0; i < 16; i++) {
      this._viewMatrix.getArray()[i] = m.getArray()[i];
    }
  }

  /**
   * モデルの追加
   */
  public addModel(sceneIndex: number = 0): void {
    this._sceneIndex = sceneIndex;
    this.changeScene(this._sceneIndex);
  }

  /**
   * コンストラクタ
   */
  public constructor() {
    this._subdelegate = null;
    this._viewMatrix = new CubismMatrix44();
    this._models = new csmVector<LAppModel>();
    this._sceneIndex = 0;

    this.emotionAnalyzer = new EmotionAnalyzer();
    this.emotionSync = new EmotionSync();
  }

  /**
   * 解放する。
   */
  public release(): void {}

  /**
   * 初期化する。
   * @param subdelegate
   */
  public initialize(subdelegate: LAppSubdelegate): void {
    this._subdelegate = subdelegate;
    this.changeScene(this._sceneIndex);
  }

  /**
   * 自身が所属するSubdelegate
   */
  private _subdelegate: LAppSubdelegate;

  _viewMatrix: CubismMatrix44; // モデル描画に用いるview行列
  _models: csmVector<LAppModel>; // モデルインスタンスのコンテナ
  private _sceneIndex: number; // 表示するシーンのインデックス値

  // モーション再生開始のコールバック関数
  beganMotion = (self: ACubismMotion): void => {
    LAppPal.printMessage('Motion Began:');
    console.log(self);
  };
  // モーション再生終了のコールバック関数
  finishedMotion = (self: ACubismMotion): void => {
    LAppPal.printMessage('Motion Finished:');
    console.log(self);
  };
}
