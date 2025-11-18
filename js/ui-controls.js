/**
 * UI Controls and Event Handling
 * UIコントロールとイベントハンドリング
 */

class UIControls {
    constructor(simulation) {
        this.simulation = simulation;
        this.isMouseDown = false;
        this.lastMouseX = 0;
        this.lastMouseY = 0;

        this.initEventListeners();
        this.initUI();
    }

    /**
     * イベントリスナーを初期化
     */
    initEventListeners() {
        const canvas = this.simulation.canvas;

        // マウスイベント
        canvas.addEventListener('mousedown', (e) => this.onMouseDown(e));
        canvas.addEventListener('mousemove', (e) => this.onMouseMove(e));
        canvas.addEventListener('mouseup', (e) => this.onMouseUp(e));
        canvas.addEventListener('mouseleave', (e) => this.onMouseUp(e));

        // タッチイベント（モバイル対応）
        canvas.addEventListener('touchstart', (e) => this.onTouchStart(e), { passive: false });
        canvas.addEventListener('touchmove', (e) => this.onTouchMove(e), { passive: false });
        canvas.addEventListener('touchend', (e) => this.onTouchEnd(e));

        // ウィンドウリサイズ
        window.addEventListener('resize', () => this.onResize());
    }

    /**
     * UIコントロールを初期化
     */
    initUI() {
        // 一時停止/再生ボタン
        const pauseBtn = document.getElementById('pause-btn');
        if (pauseBtn) {
            pauseBtn.addEventListener('click', () => {
                const isPaused = this.simulation.togglePause();
                pauseBtn.textContent = isPaused ? '▶ 再生' : '⏸ 一時停止';
            });
        }

        // リセットボタン
        const resetBtn = document.getElementById('reset-btn');
        if (resetBtn) {
            resetBtn.addEventListener('click', () => {
                this.simulation.reset();
            });
        }

        // 粘性スライダー
        const viscositySlider = document.getElementById('viscosity');
        const viscosityValue = document.getElementById('viscosity-value');
        if (viscositySlider && viscosityValue) {
            viscositySlider.addEventListener('input', (e) => {
                const value = parseFloat(e.target.value);
                viscosityValue.textContent = value.toFixed(2);
                this.simulation.updateConfig({ viscosity: value });
            });
        }

        // 速度減衰スライダー
        const velDissipationSlider = document.getElementById('velocity-dissipation');
        const velDissipationValue = document.getElementById('velocity-dissipation-value');
        if (velDissipationSlider && velDissipationValue) {
            velDissipationSlider.addEventListener('input', (e) => {
                const value = parseFloat(e.target.value);
                velDissipationValue.textContent = value.toFixed(3);
                this.simulation.updateConfig({ velocityDissipation: value });
            });
        }

        // 色減衰スライダー
        const dyeDissipationSlider = document.getElementById('dye-dissipation');
        const dyeDissipationValue = document.getElementById('dye-dissipation-value');
        if (dyeDissipationSlider && dyeDissipationValue) {
            dyeDissipationSlider.addEventListener('input', (e) => {
                const value = parseFloat(e.target.value);
                dyeDissipationValue.textContent = value.toFixed(3);
                this.simulation.updateConfig({ dyeDissipation: value });
            });
        }

        // 圧力反復回数スライダー
        const pressureIterSlider = document.getElementById('pressure-iterations');
        const pressureIterValue = document.getElementById('pressure-iterations-value');
        if (pressureIterSlider && pressureIterValue) {
            pressureIterSlider.addEventListener('input', (e) => {
                const value = parseInt(e.target.value);
                pressureIterValue.textContent = value;
                this.simulation.updateConfig({ pressureIterations: value });
            });
        }

        // 重力方向
        const gravitySelect = document.getElementById('gravity-direction');
        if (gravitySelect) {
            gravitySelect.addEventListener('change', (e) => {
                const direction = e.target.value;
                const gravityMap = {
                    'none': [0, 0],
                    'down': [0, -0.0003],
                    'up': [0, 0.0003],
                    'left': [-0.0003, 0],
                    'right': [0.0003, 0]
                };
                this.simulation.updateConfig({ gravity: gravityMap[direction] });
            });
        }

        // 詳細設定の折りたたみ
        const advancedToggle = document.getElementById('advanced-toggle');
        const advancedSettings = document.getElementById('advanced-settings');
        if (advancedToggle && advancedSettings) {
            advancedToggle.addEventListener('click', () => {
                const isHidden = advancedSettings.style.display === 'none';
                advancedSettings.style.display = isHidden ? 'block' : 'none';
                advancedToggle.textContent = isHidden ? '▼ 詳細設定' : '▶ 詳細設定';
            });
        }

        // シミュレーション解像度
        const simResolutionSelect = document.getElementById('sim-resolution');
        if (simResolutionSelect) {
            simResolutionSelect.addEventListener('change', (e) => {
                const resolution = parseInt(e.target.value);
                // 解像度変更にはシミュレーションの再初期化が必要
                // 簡易的に警告を表示
                if (confirm('解像度を変更するにはページを再読み込みする必要があります。続行しますか？')) {
                    localStorage.setItem('simResolution', resolution);
                    location.reload();
                }
            });
        }
    }

    /**
     * マウス座標を正規化（0-1の範囲）
     * @param {number} x
     * @param {number} y
     * @returns {Object} { x, y }
     */
    getNormalizedMousePosition(x, y) {
        const rect = this.simulation.canvas.getBoundingClientRect();
        return {
            x: (x - rect.left) / rect.width,
            y: 1.0 - (y - rect.top) / rect.height // Y座標を反転
        };
    }

    /**
     * ランダムな色を生成
     * @returns {Array} [r, g, b]
     */
    generateRandomColor() {
        const hue = Math.random();
        const saturation = 0.8 + Math.random() * 0.2;
        const value = 0.8 + Math.random() * 0.2;

        // HSVからRGBへ変換
        const c = value * saturation;
        const x = c * (1 - Math.abs((hue * 6) % 2 - 1));
        const m = value - c;

        let r, g, b;
        if (hue < 1/6) {
            [r, g, b] = [c, x, 0];
        } else if (hue < 2/6) {
            [r, g, b] = [x, c, 0];
        } else if (hue < 3/6) {
            [r, g, b] = [0, c, x];
        } else if (hue < 4/6) {
            [r, g, b] = [0, x, c];
        } else if (hue < 5/6) {
            [r, g, b] = [x, 0, c];
        } else {
            [r, g, b] = [c, 0, x];
        }

        return [(r + m) * 2, (g + m) * 2, (b + m) * 2];
    }

    /**
     * マウスダウンイベント
     */
    onMouseDown(e) {
        this.isMouseDown = true;
        const pos = this.getNormalizedMousePosition(e.clientX, e.clientY);
        this.lastMouseX = pos.x;
        this.lastMouseY = pos.y;

        // クリックで色を追加
        const color = this.generateRandomColor();
        this.simulation.addDye(pos.x, pos.y, color, 0.005);
    }

    /**
     * マウスムーブイベント
     */
    onMouseMove(e) {
        const pos = this.getNormalizedMousePosition(e.clientX, e.clientY);

        if (this.isMouseDown) {
            // マウスの移動量から速度を計算
            const dx = (pos.x - this.lastMouseX) * 50;
            const dy = (pos.y - this.lastMouseY) * 50;

            // 力を加える
            this.simulation.applyForce(pos.x, pos.y, dx, dy, 0.008);

            // 色を追加
            const color = this.generateRandomColor();
            this.simulation.addDye(pos.x, pos.y, color, 0.005);
        }

        this.lastMouseX = pos.x;
        this.lastMouseY = pos.y;
    }

    /**
     * マウスアップイベント
     */
    onMouseUp(e) {
        this.isMouseDown = false;
    }

    /**
     * タッチスタートイベント
     */
    onTouchStart(e) {
        e.preventDefault();
        const touch = e.touches[0];
        this.isMouseDown = true;
        const pos = this.getNormalizedMousePosition(touch.clientX, touch.clientY);
        this.lastMouseX = pos.x;
        this.lastMouseY = pos.y;

        const color = this.generateRandomColor();
        this.simulation.addDye(pos.x, pos.y, color, 0.005);
    }

    /**
     * タッチムーブイベント
     */
    onTouchMove(e) {
        e.preventDefault();
        const touch = e.touches[0];
        const pos = this.getNormalizedMousePosition(touch.clientX, touch.clientY);

        if (this.isMouseDown) {
            const dx = (pos.x - this.lastMouseX) * 50;
            const dy = (pos.y - this.lastMouseY) * 50;

            this.simulation.applyForce(pos.x, pos.y, dx, dy, 0.008);

            const color = this.generateRandomColor();
            this.simulation.addDye(pos.x, pos.y, color, 0.005);
        }

        this.lastMouseX = pos.x;
        this.lastMouseY = pos.y;
    }

    /**
     * タッチエンドイベント
     */
    onTouchEnd(e) {
        this.isMouseDown = false;
    }

    /**
     * リサイズイベント
     */
    onResize() {
        this.simulation.resize();
    }

    /**
     * FPS表示を更新
     * @param {number} fps
     */
    updateFPS(fps) {
        const fpsDisplay = document.getElementById('fps-value');
        if (fpsDisplay) {
            fpsDisplay.textContent = fps.toFixed(1);
        }
    }
}
