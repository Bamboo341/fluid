/**
 * Fluid Simulation Core
 * Navier-Stokes方程式に基づく流体シミュレーションのコアロジック
 */

class FluidSimulation {
    constructor(canvas, config = {}) {
        this.canvas = canvas;
        this.gl = WebGLUtils.createContext(canvas);

        if (!this.gl) {
            throw new Error('Failed to initialize WebGL 2.0');
        }

        // デフォルト設定
        this.config = {
            simResolution: config.simResolution || 512,
            dyeResolution: config.dyeResolution || 512,
            viscosity: config.viscosity || 0.1,
            diffusion: config.diffusion || 0.0,
            velocityDissipation: config.velocityDissipation || 0.98,
            dyeDissipation: config.dyeDissipation || 0.99,
            pressureIterations: config.pressureIterations || 30,
            gravity: config.gravity || [0, 0],
            ...config
        };

        this.initPrograms();
        this.initFramebuffers();
        this.initBuffers();

        this.paused = false;
        this.time = 0;
    }

    /**
     * シェーダープログラムを初期化
     */
    initPrograms() {
        const gl = this.gl;

        this.programs = {
            advection: WebGLUtils.createProgram(gl, Shaders.baseVertexShader, Shaders.advectionShader),
            divergence: WebGLUtils.createProgram(gl, Shaders.baseVertexShader, Shaders.divergenceShader),
            pressure: WebGLUtils.createProgram(gl, Shaders.baseVertexShader, Shaders.pressureShader),
            gradientSubtract: WebGLUtils.createProgram(gl, Shaders.baseVertexShader, Shaders.gradientSubtractShader),
            externalForce: WebGLUtils.createProgram(gl, Shaders.baseVertexShader, Shaders.externalForceShader),
            addDye: WebGLUtils.createProgram(gl, Shaders.baseVertexShader, Shaders.addDyeShader),
            diffusion: WebGLUtils.createProgram(gl, Shaders.baseVertexShader, Shaders.diffusionShader),
            display: WebGLUtils.createProgram(gl, Shaders.baseVertexShader, Shaders.displayShader),
            clear: WebGLUtils.createProgram(gl, Shaders.baseVertexShader, Shaders.clearShader)
        };
    }

    /**
     * フレームバッファを初期化
     */
    initFramebuffers() {
        const gl = this.gl;
        const simRes = this.config.simResolution;
        const dyeRes = this.config.dyeResolution;

        // RGBAフロートテクスチャ
        const texType = gl.FLOAT;
        const rgba = gl.RGBA;
        const rgba16f = gl.RGBA16F;

        // 速度場（2成分だが、RGBAを使用）
        this.velocity = WebGLUtils.createDoubleFBO(gl, simRes, simRes, rgba16f, rgba, texType);

        // 染料場
        this.dye = WebGLUtils.createDoubleFBO(gl, dyeRes, dyeRes, rgba16f, rgba, texType);

        // 発散場
        this.divergence = WebGLUtils.createFramebuffer(gl, simRes, simRes, gl.R16F, gl.RED, texType);

        // 圧力場
        this.pressure = WebGLUtils.createDoubleFBO(gl, simRes, simRes, gl.R16F, gl.RED, texType);
    }

    /**
     * 頂点バッファを初期化
     */
    initBuffers() {
        this.quadBuffer = WebGLUtils.createFullscreenQuad(this.gl);
    }

    /**
     * フレーム更新
     * @param {number} deltaTime
     */
    update(deltaTime) {
        if (this.paused) return;

        const dt = Math.min(deltaTime, 1 / 60); // 最大デルタタイムを制限
        this.time += dt;

        const gl = this.gl;
        const simRes = this.config.simResolution;

        gl.viewport(0, 0, simRes, simRes);

        // 拡散（粘性が高い場合）
        if (this.config.viscosity > 0.0) {
            this.applyDiffusion(dt);
        }

        // 移流
        this.advect(this.velocity, this.velocity, dt, this.config.velocityDissipation, simRes);

        // 発散を計算
        this.computeDivergence();

        // 圧力を解く
        this.solvePressure();

        // 速度場から圧力勾配を減算
        this.subtractGradient();

        // 染料の移流
        const dyeRes = this.config.dyeResolution;
        gl.viewport(0, 0, dyeRes, dyeRes);
        this.advect(this.dye, this.dye, dt, this.config.dyeDissipation, dyeRes);
    }

    /**
     * 拡散を適用（粘性）
     * @param {number} dt
     */
    applyDiffusion(dt) {
        const gl = this.gl;
        const program = this.programs.diffusion;

        gl.useProgram(program);

        const texelSize = 1.0 / this.config.simResolution;
        gl.uniform2f(gl.getUniformLocation(program, 'u_texelSize'), texelSize, texelSize);
        gl.uniform1f(gl.getUniformLocation(program, 'u_viscosity'), this.config.viscosity);
        gl.uniform1f(gl.getUniformLocation(program, 'u_dt'), dt);

        // 複数回反復
        for (let i = 0; i < 20; i++) {
            WebGLUtils.bindTexture(gl, program, 'u_velocity', this.velocity.read.texture, 0);

            gl.bindFramebuffer(gl.FRAMEBUFFER, this.velocity.write.fbo);
            WebGLUtils.drawFullscreenQuad(gl, this.quadBuffer, program);

            this.velocity.swap();
        }

        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    /**
     * 移流を適用（セミラグランジアン法）
     * @param {Object} target - 移流させる場
     * @param {Object} source - 参照する場
     * @param {number} dt
     * @param {number} dissipation
     * @param {number} resolution - テクスチャの解像度
     */
    advect(target, source, dt, dissipation, resolution) {
        const gl = this.gl;
        const program = this.programs.advection;

        gl.useProgram(program);

        const texelSize = 1.0 / resolution;
        gl.uniform2f(gl.getUniformLocation(program, 'u_texelSize'), texelSize, texelSize);
        gl.uniform1f(gl.getUniformLocation(program, 'u_dt'), dt);
        gl.uniform1f(gl.getUniformLocation(program, 'u_dissipation'), dissipation);

        WebGLUtils.bindTexture(gl, program, 'u_velocity', this.velocity.read.texture, 0);
        WebGLUtils.bindTexture(gl, program, 'u_source', source.read.texture, 1);

        gl.bindFramebuffer(gl.FRAMEBUFFER, target.write.fbo);
        WebGLUtils.drawFullscreenQuad(gl, this.quadBuffer, program);

        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        target.swap();
    }

    /**
     * 発散を計算
     */
    computeDivergence() {
        const gl = this.gl;
        const program = this.programs.divergence;

        gl.useProgram(program);

        const texelSize = 1.0 / this.config.simResolution;
        gl.uniform2f(gl.getUniformLocation(program, 'u_texelSize'), texelSize, texelSize);

        WebGLUtils.bindTexture(gl, program, 'u_velocity', this.velocity.read.texture, 0);

        gl.bindFramebuffer(gl.FRAMEBUFFER, this.divergence.fbo);
        WebGLUtils.drawFullscreenQuad(gl, this.quadBuffer, program);

        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    /**
     * 圧力を解く（ヤコビ反復）
     */
    solvePressure() {
        const gl = this.gl;
        const program = this.programs.pressure;

        gl.useProgram(program);

        const texelSize = 1.0 / this.config.simResolution;
        gl.uniform2f(gl.getUniformLocation(program, 'u_texelSize'), texelSize, texelSize);

        WebGLUtils.bindTexture(gl, program, 'u_divergence', this.divergence.texture, 1);

        // 反復
        for (let i = 0; i < this.config.pressureIterations; i++) {
            WebGLUtils.bindTexture(gl, program, 'u_pressure', this.pressure.read.texture, 0);

            gl.bindFramebuffer(gl.FRAMEBUFFER, this.pressure.write.fbo);
            WebGLUtils.drawFullscreenQuad(gl, this.quadBuffer, program);

            this.pressure.swap();
        }

        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    /**
     * 圧力勾配を減算
     */
    subtractGradient() {
        const gl = this.gl;
        const program = this.programs.gradientSubtract;

        gl.useProgram(program);

        const texelSize = 1.0 / this.config.simResolution;
        gl.uniform2f(gl.getUniformLocation(program, 'u_texelSize'), texelSize, texelSize);

        WebGLUtils.bindTexture(gl, program, 'u_velocity', this.velocity.read.texture, 0);
        WebGLUtils.bindTexture(gl, program, 'u_pressure', this.pressure.read.texture, 1);

        gl.bindFramebuffer(gl.FRAMEBUFFER, this.velocity.write.fbo);
        WebGLUtils.drawFullscreenQuad(gl, this.quadBuffer, program);

        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        this.velocity.swap();
    }

    /**
     * 外力を追加（マウス入力など）
     * @param {number} x - 正規化されたX座標 (0-1)
     * @param {number} y - 正規化されたY座標 (0-1)
     * @param {number} dx - X方向の力
     * @param {number} dy - Y方向の力
     * @param {number} radius - 影響範囲
     */
    applyForce(x, y, dx, dy, radius = 0.01) {
        const gl = this.gl;
        const program = this.programs.externalForce;

        gl.viewport(0, 0, this.config.simResolution, this.config.simResolution);
        gl.useProgram(program);

        gl.uniform2f(gl.getUniformLocation(program, 'u_force'), dx, dy);
        gl.uniform2f(gl.getUniformLocation(program, 'u_center'), x, y);
        gl.uniform1f(gl.getUniformLocation(program, 'u_radius'), radius);
        gl.uniform2f(gl.getUniformLocation(program, 'u_gravity'),
            this.config.gravity[0], this.config.gravity[1]);

        WebGLUtils.bindTexture(gl, program, 'u_velocity', this.velocity.read.texture, 0);

        gl.bindFramebuffer(gl.FRAMEBUFFER, this.velocity.write.fbo);
        WebGLUtils.drawFullscreenQuad(gl, this.quadBuffer, program);

        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        this.velocity.swap();
    }

    /**
     * 染料を追加
     * @param {number} x - 正規化されたX座標 (0-1)
     * @param {number} y - 正規化されたY座標 (0-1)
     * @param {Array} color - RGB配列 [r, g, b]
     * @param {number} radius - 影響範囲
     */
    addDye(x, y, color, radius = 0.01) {
        const gl = this.gl;
        const program = this.programs.addDye;

        gl.viewport(0, 0, this.config.dyeResolution, this.config.dyeResolution);
        gl.useProgram(program);

        gl.uniform3f(gl.getUniformLocation(program, 'u_color'), color[0], color[1], color[2]);
        gl.uniform2f(gl.getUniformLocation(program, 'u_center'), x, y);
        gl.uniform1f(gl.getUniformLocation(program, 'u_radius'), radius);

        WebGLUtils.bindTexture(gl, program, 'u_dye', this.dye.read.texture, 0);

        gl.bindFramebuffer(gl.FRAMEBUFFER, this.dye.write.fbo);
        WebGLUtils.drawFullscreenQuad(gl, this.quadBuffer, program);

        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        this.dye.swap();
    }

    /**
     * 画面に描画
     */
    render() {
        const gl = this.gl;
        const program = this.programs.display;

        // ビューポートをキャンバスサイズに設定
        gl.viewport(0, 0, this.canvas.width, this.canvas.height);
        gl.useProgram(program);

        WebGLUtils.bindTexture(gl, program, 'u_dye', this.dye.read.texture, 0);

        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        WebGLUtils.drawFullscreenQuad(gl, this.quadBuffer, program);
    }

    /**
     * シミュレーションをリセット
     */
    reset() {
        const gl = this.gl;
        const program = this.programs.clear;

        gl.useProgram(program);

        // 速度場をクリア
        gl.uniform4f(gl.getUniformLocation(program, 'u_color'), 0, 0, 0, 1);
        gl.viewport(0, 0, this.config.simResolution, this.config.simResolution);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.velocity.read.fbo);
        WebGLUtils.drawFullscreenQuad(gl, this.quadBuffer, program);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.velocity.write.fbo);
        WebGLUtils.drawFullscreenQuad(gl, this.quadBuffer, program);

        // 染料場をクリア
        gl.viewport(0, 0, this.config.dyeResolution, this.config.dyeResolution);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.dye.read.fbo);
        WebGLUtils.drawFullscreenQuad(gl, this.quadBuffer, program);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.dye.write.fbo);
        WebGLUtils.drawFullscreenQuad(gl, this.quadBuffer, program);

        // 圧力場をクリア
        gl.viewport(0, 0, this.config.simResolution, this.config.simResolution);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.pressure.read.fbo);
        WebGLUtils.drawFullscreenQuad(gl, this.quadBuffer, program);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.pressure.write.fbo);
        WebGLUtils.drawFullscreenQuad(gl, this.quadBuffer, program);

        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    /**
     * 設定を更新
     * @param {Object} newConfig
     */
    updateConfig(newConfig) {
        Object.assign(this.config, newConfig);
    }

    /**
     * 一時停止/再生
     */
    togglePause() {
        this.paused = !this.paused;
        return this.paused;
    }

    /**
     * キャンバスサイズを更新
     */
    resize() {
        const width = this.canvas.clientWidth;
        const height = this.canvas.clientHeight;

        if (this.canvas.width !== width || this.canvas.height !== height) {
            this.canvas.width = width;
            this.canvas.height = height;
        }
    }
}
