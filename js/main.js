/**
 * Main Application Entry Point
 * アプリケーションのメインエントリーポイント
 */

class Application {
    constructor() {
        this.canvas = document.getElementById('canvas');
        this.fpsCounter = new FPSCounter();

        // ローカルストレージから解像度を読み込み
        const savedResolution = localStorage.getItem('simResolution');
        const simResolution = savedResolution ? parseInt(savedResolution) : 512;

        // シミュレーション設定
        const config = {
            simResolution: simResolution,
            dyeResolution: simResolution,
            viscosity: 0.1,
            diffusion: 0.0,
            velocityDissipation: 0.98,
            dyeDissipation: 0.99,
            pressureIterations: 30,
            gravity: [0, 0]
        };

        try {
            // シミュレーションを初期化
            this.simulation = new FluidSimulation(this.canvas, config);

            // UIコントロールを初期化
            this.controls = new UIControls(this.simulation);

            // 初期リサイズ
            this.simulation.resize();

            // アニメーションループを開始
            this.lastTime = performance.now();
            this.animate();

            // WebGL対応メッセージを非表示
            this.hideError();

        } catch (error) {
            console.error('Failed to initialize application:', error);
            this.showError('WebGL 2.0に対応していないブラウザです。Chrome、Firefox、またはEdgeの最新版をお試しください。');
        }
    }

    /**
     * アニメーションループ
     */
    animate() {
        requestAnimationFrame(() => this.animate());

        const currentTime = performance.now();
        const deltaTime = (currentTime - this.lastTime) / 1000; // 秒に変換
        this.lastTime = currentTime;

        // FPS計測
        this.fpsCounter.update(deltaTime);
        this.controls.updateFPS(this.fpsCounter.fps);

        // シミュレーション更新
        this.simulation.update(deltaTime);

        // レンダリング
        this.simulation.render();
    }

    /**
     * エラーメッセージを表示
     */
    showError(message) {
        const errorDiv = document.getElementById('error-message');
        if (errorDiv) {
            errorDiv.textContent = message;
            errorDiv.style.display = 'block';
        }

        const canvas = document.getElementById('canvas');
        if (canvas) {
            canvas.style.display = 'none';
        }
    }

    /**
     * エラーメッセージを非表示
     */
    hideError() {
        const errorDiv = document.getElementById('error-message');
        if (errorDiv) {
            errorDiv.style.display = 'none';
        }
    }
}

/**
 * FPS計測用クラス
 */
class FPSCounter {
    constructor() {
        this.fps = 0;
        this.frames = 0;
        this.lastTime = performance.now();
    }

    update(deltaTime) {
        this.frames++;
        const currentTime = performance.now();

        // 1秒ごとにFPSを更新
        if (currentTime - this.lastTime >= 1000) {
            this.fps = this.frames * 1000 / (currentTime - this.lastTime);
            this.frames = 0;
            this.lastTime = currentTime;
        }
    }
}

// DOMContentLoadedでアプリケーションを初期化
document.addEventListener('DOMContentLoaded', () => {
    new Application();
});
