/**
 * Physics-based spring animation utility
 *
 * Implements a damped spring oscillator that smoothly animates toward a target value.
 * Used for all tilt, shadow, and refraction animations to create natural, fluid motion.
 *
 * @example
 * const spring = new Spring(0, 300, 20); // value=0, stiffness=300, damping=20
 * spring.setTarget(10); // animate toward 10
 * let value = spring.update(0.016); // update with 16ms delta
 * while (!spring.isSettled()) {
 *   value = spring.update(0.016);
 * }
 */

export class Spring {
    private value: number;
    private target: number;
    private velocity: number;
    private stiffness: number;
    private damping: number;

    /**
     * Create a new spring animator
     * @param v Initial value
     * @param s Stiffness coefficient (higher = faster, less bouncy). Default: 300
     * @param d Damping coefficient (higher = less oscillation). Default: 20
     */
    constructor(v: number, s = 300, d = 20) {
        this.value = v;
        this.target = v;
        this.velocity = 0;
        this.stiffness = s;
        this.damping = d;
    }

    /**
     * Set the target value to animate toward
     * @param t New target value
     */
    setTarget(t: number): void {
        this.target = t;
    }

    /**
     * Update spring stiffness and damping coefficients in place without
     * resetting current position or momentum.
     */
    setPhysics(stiffness: number, damping: number): void {
        this.stiffness = Math.max(1, stiffness);
        this.damping = Math.max(0.5, damping);
    }

    public getStiffness(): number {
        return this.stiffness;
    }

    public getDamping(): number {
        return this.damping;
    }

    public getDampingRatio(): number {
        return this.damping / (2 * Math.sqrt(Math.max(1, this.stiffness)));
    }

    public getTarget(): number {
        return this.target;
    }

    public getValue(): number {
        return this.value;
    }

    public getVelocity(): number {
        return this.velocity;
    }

    public setValue(v: number): void {
        this.value = v;
    }

    /**
     * Update the spring for a time step (sub-stepped for numerical stability under high damping)
     * @param dt Delta time in seconds (typically 0.016 for 60fps)
     * @return Current value after this frame
     */
    update(dt: number): number {
        const safeDt = Math.max(0, dt);
        const steps = safeDt > 0.016 ? 2 : 1;
        const stepDt = safeDt / steps;
        for (let i = 0; i < steps; i++) {
            const f: number = (this.target - this.value) * this.stiffness;
            const dmp: number = this.velocity * this.damping;
            this.velocity += (f - dmp) * stepDt;
            this.value += this.velocity * stepDt;
        }
        return this.value;
    }

    /**
     * Check if the spring has essentially stopped oscillating
     * @return True if value and velocity are both very close to 0
     */
    isSettled(): boolean {
        return (
            Math.abs(this.target - this.value) < 0.001 &&
            Math.abs(this.velocity) < 0.001
        );
    }
}

/**
 * Analytic underdamped harmonic spring progress curve mapped cleanly to [0, 1].
 * Starts at 0 with zero velocity, offers a subtle spring overshoot when
 * dampingRatio < 1 (e.g. 0.72 gives ~3.8% overshoot), and lands on exact 1.0 at t >= 1.
 */
export function sampleDampedSpring(
    t: number,
    dampingRatio = 0.72,
    naturalFreq = 11.5
): number {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    const zeta = Math.max(0.15, Math.min(0.99, dampingRatio));
    const omega = Math.max(1, naturalFreq);
    const root = Math.sqrt(1 - zeta * zeta);
    const omegaD = omega * root;
    const evalCurve = (u: number): number =>
        1 -
        Math.exp(-zeta * omega * u) *
            (Math.cos(omegaD * u) + (zeta / root) * Math.sin(omegaD * u));
    const settleEnd = evalCurve(1);
    return settleEnd > 0 ? evalCurve(t) / settleEnd : evalCurve(t);
}

/** Named spring presets shared across Liquid Glass components */
export type SpringPresetName = "snappy" | "gentle" | "bouncy" | "sheet" | "crisp";

/** Unified physics + analytic curve specification for a spring preset */
export interface SpringPresetSpec {
    /** Hooke's law stiffness coefficient for `Spring` oscillators */
    stiffness: number;
    /** Viscous damping coefficient for `Spring` oscillators */
    damping: number;
    /** Normalized damping ratio for `sampleDampedSpring` (0.15–0.99) */
    dampingRatio: number;
    /** Natural angular frequency for `sampleDampedSpring` */
    naturalFreq: number;
    /** Matching CSS cubic-bezier curve for lightweight CSS transitions */
    cssEasing: string;
    /** Baseline transition duration in ms */
    durationMs: number;
}

/**
 * Shared spring motion presets unifying oscillator physics, analytic rAF curves,
 * and CSS easing tokens across every Liquid Glass component.
 */
export const SPRING_PRESETS: Record<SpringPresetName, SpringPresetSpec> = {
    snappy: {
        stiffness: 460,
        damping: 32,
        dampingRatio: 0.82,
        naturalFreq: 14.0,
        cssEasing: "cubic-bezier(0.22, 1.12, 0.36, 1)",
        durationMs: 220,
    },
    gentle: {
        stiffness: 300,
        damping: 28,
        dampingRatio: 0.88,
        naturalFreq: 10.5,
        cssEasing: "cubic-bezier(0.22, 1, 0.36, 1)",
        durationMs: 320,
    },
    bouncy: {
        stiffness: 380,
        damping: 22,
        dampingRatio: 0.68,
        naturalFreq: 12.2,
        cssEasing: "cubic-bezier(0.22, 1.28, 0.36, 1)",
        durationMs: 420,
    },
    sheet: {
        stiffness: 340,
        damping: 30,
        dampingRatio: 0.82,
        naturalFreq: 11.4,
        cssEasing: "cubic-bezier(0.22, 1.1, 0.36, 1)",
        durationMs: 380,
    },
    crisp: {
        stiffness: 520,
        damping: 42,
        dampingRatio: 0.96,
        naturalFreq: 11.0,
        cssEasing: "cubic-bezier(0.2, 0.9, 0.3, 1)",
        durationMs: 200,
    },
};

/**
 * Resolve a preset name or partial spec override into a complete `SpringPresetSpec`.
 */
export function resolveSpringPreset(
    preset?: SpringPresetName | Partial<SpringPresetSpec>,
    fallback: SpringPresetName = "gentle"
): SpringPresetSpec {
    const base = SPRING_PRESETS[fallback];
    if (!preset) return { ...base };
    if (typeof preset === "string") {
        return { ...(SPRING_PRESETS[preset] ?? base) };
    }
    return {
        stiffness: Math.max(1, preset.stiffness ?? base.stiffness),
        damping: Math.max(0.5, preset.damping ?? base.damping),
        dampingRatio: Math.max(0.15, Math.min(0.99, preset.dampingRatio ?? base.dampingRatio)),
        naturalFreq: Math.max(1, preset.naturalFreq ?? base.naturalFreq),
        cssEasing: preset.cssEasing ?? base.cssEasing,
        durationMs: Math.max(0, preset.durationMs ?? base.durationMs),
    };
}

/**
 * Derive a `[stiffness, damping]` oscillator tuple from a named `SPRING_PRESETS`
 * entry with optional dimensionless scale multipliers for fine per-axis tuning.
 */
export function toSpringTuple(
    preset: SpringPresetName,
    stiffnessScale = 1,
    dampingScale = 1
): readonly [number, number] {
    const spec = SPRING_PRESETS[preset] ?? SPRING_PRESETS.gentle;
    return [
        Math.round(Math.max(1, spec.stiffness * stiffnessScale)),
        Number(Math.max(0.5, spec.damping * dampingScale).toFixed(2)),
    ] as const;
}