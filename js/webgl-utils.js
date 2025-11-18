/**
 * WebGL Utilities
 * WebGL 2.0の初期化とユーティリティ関数
 */

class WebGLUtils {
    /**
     * WebGL 2.0コンテキストを初期化
     * @param {HTMLCanvasElement} canvas
     * @returns {WebGL2RenderingContext|null}
     */
    static createContext(canvas) {
        const gl = canvas.getContext('webgl2', {
            alpha: false,
            depth: false,
            stencil: false,
            antialias: false,
            preserveDrawingBuffer: false
        });

        if (!gl) {
            console.error('WebGL 2.0 is not supported');
            return null;
        }

        // 拡張機能の確認
        const ext = gl.getExtension('EXT_color_buffer_float');
        if (!ext) {
            console.error('EXT_color_buffer_float is not supported');
            return null;
        }

        return gl;
    }

    /**
     * シェーダーをコンパイル
     * @param {WebGL2RenderingContext} gl
     * @param {number} type - gl.VERTEX_SHADER or gl.FRAGMENT_SHADER
     * @param {string} source
     * @returns {WebGLShader|null}
     */
    static compileShader(gl, type, source) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);

        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            console.error('Shader compilation error:', gl.getShaderInfoLog(shader));
            gl.deleteShader(shader);
            return null;
        }

        return shader;
    }

    /**
     * シェーダープログラムを作成
     * @param {WebGL2RenderingContext} gl
     * @param {string} vertexSource
     * @param {string} fragmentSource
     * @returns {WebGLProgram|null}
     */
    static createProgram(gl, vertexSource, fragmentSource) {
        const vertexShader = this.compileShader(gl, gl.VERTEX_SHADER, vertexSource);
        const fragmentShader = this.compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);

        if (!vertexShader || !fragmentShader) {
            return null;
        }

        const program = gl.createProgram();
        gl.attachShader(program, vertexShader);
        gl.attachShader(program, fragmentShader);
        gl.linkProgram(program);

        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            console.error('Program linking error:', gl.getProgramInfoLog(program));
            gl.deleteProgram(program);
            return null;
        }

        // シェーダーは削除可能（プログラムにリンク済み）
        gl.deleteShader(vertexShader);
        gl.deleteShader(fragmentShader);

        return program;
    }

    /**
     * フレームバッファオブジェクトを作成
     * @param {WebGL2RenderingContext} gl
     * @param {number} width
     * @param {number} height
     * @param {number} internalFormat
     * @param {number} format
     * @param {number} type
     * @returns {Object} { fbo, texture }
     */
    static createFramebuffer(gl, width, height, internalFormat, format, type) {
        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, width, height, 0, format, type, null);

        const fbo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);

        const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
        if (status !== gl.FRAMEBUFFER_COMPLETE) {
            console.error('Framebuffer is not complete:', status);
        }

        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);

        return { fbo, texture };
    }

    /**
     * ダブルフレームバッファ（ping-pong用）を作成
     * @param {WebGL2RenderingContext} gl
     * @param {number} width
     * @param {number} height
     * @param {number} internalFormat
     * @param {number} format
     * @param {number} type
     * @returns {Object} { read, write, swap }
     */
    static createDoubleFBO(gl, width, height, internalFormat, format, type) {
        let fbo1 = this.createFramebuffer(gl, width, height, internalFormat, format, type);
        let fbo2 = this.createFramebuffer(gl, width, height, internalFormat, format, type);

        return {
            get read() {
                return fbo1;
            },
            get write() {
                return fbo2;
            },
            swap() {
                const temp = fbo1;
                fbo1 = fbo2;
                fbo2 = temp;
            }
        };
    }

    /**
     * フルスクリーン用の頂点バッファを作成
     * @param {WebGL2RenderingContext} gl
     * @returns {WebGLBuffer}
     */
    static createFullscreenQuad(gl) {
        const buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        // フルスクリーンクアッド用の2つの三角形
        const vertices = new Float32Array([
            -1, -1,
             1, -1,
            -1,  1,
             1, -1,
             1,  1,
            -1,  1
        ]);
        gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
        return buffer;
    }

    /**
     * フルスクリーンクアッドを描画
     * @param {WebGL2RenderingContext} gl
     * @param {WebGLBuffer} buffer
     * @param {WebGLProgram} program
     */
    static drawFullscreenQuad(gl, buffer, program) {
        gl.useProgram(program);

        const positionLocation = gl.getAttribLocation(program, 'a_position');
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.enableVertexAttribArray(positionLocation);
        gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);

        gl.drawArrays(gl.TRIANGLES, 0, 6);

        gl.disableVertexAttribArray(positionLocation);
    }

    /**
     * ユニフォーム変数を設定するヘルパー
     * @param {WebGL2RenderingContext} gl
     * @param {WebGLProgram} program
     * @param {string} name
     * @param {*} value
     */
    static setUniform(gl, program, name, value) {
        const location = gl.getUniformLocation(program, name);
        if (location === null) return;

        if (typeof value === 'number') {
            gl.uniform1f(location, value);
        } else if (value.length === 2) {
            gl.uniform2f(location, value[0], value[1]);
        } else if (value.length === 3) {
            gl.uniform3f(location, value[0], value[1], value[2]);
        } else if (value.length === 4) {
            gl.uniform4f(location, value[0], value[1], value[2], value[3]);
        }
    }

    /**
     * テクスチャユニットにバインド
     * @param {WebGL2RenderingContext} gl
     * @param {WebGLProgram} program
     * @param {string} name
     * @param {WebGLTexture} texture
     * @param {number} unit
     */
    static bindTexture(gl, program, name, texture, unit) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        const location = gl.getUniformLocation(program, name);
        if (location !== null) {
            gl.uniform1i(location, unit);
        }
    }
}
