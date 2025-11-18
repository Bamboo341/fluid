/**
 * Shader Programs
 * 流体シミュレーション用のシェーダー定義
 */

class Shaders {
    /**
     * 基本的な頂点シェーダー（全プログラムで共通）
     */
    static get baseVertexShader() {
        return `#version 300 es
        precision highp float;

        in vec2 a_position;
        out vec2 v_texCoord;

        void main() {
            v_texCoord = a_position * 0.5 + 0.5;
            gl_Position = vec4(a_position, 0.0, 1.0);
        }`;
    }

    /**
     * 移流シェーダー（Advection）
     * セミラグランジアン法で場を移流
     */
    static get advectionShader() {
        return `#version 300 es
        precision highp float;

        in vec2 v_texCoord;
        out vec4 outColor;

        uniform sampler2D u_velocity;
        uniform sampler2D u_source;
        uniform vec2 u_texelSize;
        uniform float u_dt;
        uniform float u_dissipation;

        void main() {
            // 逆方向に辿る（セミラグランジアン法）
            vec2 coord = v_texCoord - u_dt * texture(u_velocity, v_texCoord).xy * u_texelSize;

            // バイリニア補間でサンプリング
            vec4 result = texture(u_source, coord);

            // 減衰を適用
            outColor = u_dissipation * result;
        }`;
    }

    /**
     * 発散計算シェーダー（Divergence）
     * 速度場の発散を計算
     */
    static get divergenceShader() {
        return `#version 300 es
        precision highp float;

        in vec2 v_texCoord;
        out vec4 outColor;

        uniform sampler2D u_velocity;
        uniform vec2 u_texelSize;

        void main() {
            // 中心差分で発散を計算
            float L = texture(u_velocity, v_texCoord - vec2(u_texelSize.x, 0.0)).x;
            float R = texture(u_velocity, v_texCoord + vec2(u_texelSize.x, 0.0)).x;
            float T = texture(u_velocity, v_texCoord + vec2(0.0, u_texelSize.y)).y;
            float B = texture(u_velocity, v_texCoord - vec2(0.0, u_texelSize.y)).y;

            float div = 0.5 * (R - L + T - B);
            outColor = vec4(div, 0.0, 0.0, 1.0);
        }`;
    }

    /**
     * 圧力ソルバーシェーダー（Pressure - Jacobi Iteration）
     * ヤコビ反復法でポアソン方程式を解く
     */
    static get pressureShader() {
        return `#version 300 es
        precision highp float;

        in vec2 v_texCoord;
        out vec4 outColor;

        uniform sampler2D u_pressure;
        uniform sampler2D u_divergence;
        uniform vec2 u_texelSize;

        void main() {
            // 周囲4点の圧力
            float L = texture(u_pressure, v_texCoord - vec2(u_texelSize.x, 0.0)).x;
            float R = texture(u_pressure, v_texCoord + vec2(u_texelSize.x, 0.0)).x;
            float T = texture(u_pressure, v_texCoord + vec2(0.0, u_texelSize.y)).x;
            float B = texture(u_pressure, v_texCoord - vec2(0.0, u_texelSize.y)).x;

            float divergence = texture(u_divergence, v_texCoord).x;

            // ヤコビ反復
            float pressure = 0.25 * (L + R + T + B - divergence);
            outColor = vec4(pressure, 0.0, 0.0, 1.0);
        }`;
    }

    /**
     * 勾配減算シェーダー（Gradient Subtraction）
     * 圧力勾配を速度から減算して非圧縮性を確保
     */
    static get gradientSubtractShader() {
        return `#version 300 es
        precision highp float;

        in vec2 v_texCoord;
        out vec4 outColor;

        uniform sampler2D u_velocity;
        uniform sampler2D u_pressure;
        uniform vec2 u_texelSize;

        void main() {
            // 圧力の勾配を計算
            float L = texture(u_pressure, v_texCoord - vec2(u_texelSize.x, 0.0)).x;
            float R = texture(u_pressure, v_texCoord + vec2(u_texelSize.x, 0.0)).x;
            float T = texture(u_pressure, v_texCoord + vec2(0.0, u_texelSize.y)).x;
            float B = texture(u_pressure, v_texCoord - vec2(0.0, u_texelSize.y)).x;

            vec2 gradient = 0.5 * vec2(R - L, T - B);

            // 速度から勾配を減算
            vec2 velocity = texture(u_velocity, v_texCoord).xy;
            velocity -= gradient;

            outColor = vec4(velocity, 0.0, 1.0);
        }`;
    }

    /**
     * 外力追加シェーダー（External Force）
     * マウス入力による速度場への力の追加
     */
    static get externalForceShader() {
        return `#version 300 es
        precision highp float;

        in vec2 v_texCoord;
        out vec4 outColor;

        uniform sampler2D u_velocity;
        uniform vec2 u_force;
        uniform vec2 u_center;
        uniform float u_radius;
        uniform vec2 u_gravity;

        void main() {
            vec2 velocity = texture(u_velocity, v_texCoord).xy;

            // マウスからの距離
            float dist = distance(v_texCoord, u_center);

            // ガウス分布的に力を加える
            float influence = exp(-dist * dist / u_radius);
            velocity += u_force * influence;

            // 重力を追加
            velocity += u_gravity;

            outColor = vec4(velocity, 0.0, 1.0);
        }`;
    }

    /**
     * 染料追加シェーダー（Add Dye）
     * クリック位置に色付きインクを追加
     */
    static get addDyeShader() {
        return `#version 300 es
        precision highp float;

        in vec2 v_texCoord;
        out vec4 outColor;

        uniform sampler2D u_dye;
        uniform vec3 u_color;
        uniform vec2 u_center;
        uniform float u_radius;

        void main() {
            vec3 dye = texture(u_dye, v_texCoord).rgb;

            // マウスからの距離
            float dist = distance(v_texCoord, u_center);

            // ガウス分布的に色を加える
            float influence = exp(-dist * dist / u_radius);
            dye += u_color * influence;

            outColor = vec4(dye, 1.0);
        }`;
    }

    /**
     * 拡散シェーダー（Diffusion - Jacobi Iteration）
     * 粘性による拡散を計算
     */
    static get diffusionShader() {
        return `#version 300 es
        precision highp float;

        in vec2 v_texCoord;
        out vec4 outColor;

        uniform sampler2D u_velocity;
        uniform vec2 u_texelSize;
        uniform float u_viscosity;
        uniform float u_dt;

        void main() {
            // 周囲4点の速度
            vec2 L = texture(u_velocity, v_texCoord - vec2(u_texelSize.x, 0.0)).xy;
            vec2 R = texture(u_velocity, v_texCoord + vec2(u_texelSize.x, 0.0)).xy;
            vec2 T = texture(u_velocity, v_texCoord + vec2(0.0, u_texelSize.y)).xy;
            vec2 B = texture(u_velocity, v_texCoord - vec2(0.0, u_texelSize.y)).xy;
            vec2 C = texture(u_velocity, v_texCoord).xy;

            float alpha = 1.0 / (u_viscosity * u_dt);
            float beta = 4.0 + alpha;

            vec2 velocity = (L + R + T + B + alpha * C) / beta;
            outColor = vec4(velocity, 0.0, 1.0);
        }`;
    }

    /**
     * 表示シェーダー（Display）
     * 最終的な染料場をスクリーンに描画
     */
    static get displayShader() {
        return `#version 300 es
        precision highp float;

        in vec2 v_texCoord;
        out vec4 outColor;

        uniform sampler2D u_dye;

        void main() {
            vec3 color = texture(u_dye, v_texCoord).rgb;
            outColor = vec4(color, 1.0);
        }`;
    }

    /**
     * クリアシェーダー（Clear）
     * フレームバッファをクリア
     */
    static get clearShader() {
        return `#version 300 es
        precision highp float;

        in vec2 v_texCoord;
        out vec4 outColor;

        uniform vec4 u_color;

        void main() {
            outColor = u_color;
        }`;
    }
}
