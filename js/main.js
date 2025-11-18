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

            // 初期状態でいくつかの染料と動きを追加
            this.addInitialSplats();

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
     * 初期状態で染料と動きを追加
     */
    addInitialSplats() {
        const splatCount = 5;
        for (let i = 0; i < splatCount; i++) {
            // ランダムな位置
            const x = 0.2 + Math.random() * 0.6;
            const y = 0.2 + Math.random() * 0.6;

            // ランダムな速度
            const dx = (Math.random() - 0.5) * 20;
            const dy = (Math.random() - 0.5) * 20;

            // ランダムな色（HSVからRGBへ変換）
            const hue = Math.random();
            const saturation = 0.8 + Math.random() * 0.2;
            const value = 0.8 + Math.random() * 0.2;

            const c = value * saturation;
            const x_temp = c * (1 - Math.abs((hue * 6) % 2 - 1));
            const m = value - c;

            let r, g, b;
            if (hue < 1/6) {
                [r, g, b] = [c, x_temp, 0];
            } else if (hue < 2/6) {
                [r, g, b] = [x_temp, c, 0];
            } else if (hue < 3/6) {
                [r, g, b] = [0, c, x_temp];
            } else if (hue < 4/6) {
                [r, g, b] = [0, x_temp, c];
            } else if (hue < 5/6) {
                [r, g, b] = [x_temp, 0, c];
            } else {
                [r, g, b] = [c, 0, x_temp];
            }

            const color = [(r + m) * 3, (g + m) * 3, (b + m) * 3];

            // 速度と染料を追加
            this.simulation.applyForce(x, y, dx, dy, 0.015);
            this.simulation.addDye(x, y, color, 0.01);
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
