const MODE_DEFS = {
    circuit: {
        id: 'circuit',
        name: 'Circuit',
        subtitle: 'Pure pace over multiple laps',
        accent: '#ff5c5c',
        icon: `
            <svg viewBox="0 0 64 64" aria-hidden="true">
                <path d="M15 18h34v8H15zm6 20h28v8H21z" fill="currentColor"/>
                <circle cx="18" cy="42" r="5" fill="none" stroke="currentColor" stroke-width="4"/>
                <circle cx="46" cy="22" r="5" fill="none" stroke="currentColor" stroke-width="4"/>
            </svg>
        `,
        defaultRules: {
            laps: 3,
        },
    },
    time_trial: {
        id: 'time_trial',
        name: 'Time Trial',
        subtitle: 'Fastest total time takes the banner',
        accent: '#3cc6ff',
        icon: `
            <svg viewBox="0 0 64 64" aria-hidden="true">
                <circle cx="32" cy="34" r="18" fill="none" stroke="currentColor" stroke-width="4"/>
                <path d="M24 10h16M28 34l8-10M32 16v4" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            </svg>
        `,
        defaultRules: {
            laps: 2,
        },
    },
    checkpoint_rush: {
        id: 'checkpoint_rush',
        name: 'Checkpoint Rush',
        subtitle: 'Beat the clock by chaining sectors',
        accent: '#00e29a',
        icon: `
            <svg viewBox="0 0 64 64" aria-hidden="true">
                <path d="M18 46V18l24 8-24 8" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>
                <path d="M46 18v28" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            </svg>
        `,
        defaultRules: {
            timeLimit: 90,
            laps: 99,
        },
    },
    elimination: {
        id: 'elimination',
        name: 'Elimination',
        subtitle: 'Last place gets cut on the countdown',
        accent: '#ffae42',
        icon: `
            <svg viewBox="0 0 64 64" aria-hidden="true">
                <path d="M20 18h24l-4 16H24zm6 18h12l4 12H22z" fill="currentColor"/>
                <path d="M32 8v8" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            </svg>
        `,
        defaultRules: {
            laps: 4,
            eliminationInterval: 20,
        },
    },
    battle_race: {
        id: 'battle_race',
        name: 'Battle Race',
        subtitle: 'Earn points with impact, boosts, and position',
        accent: '#c671ff',
        icon: `
            <svg viewBox="0 0 64 64" aria-hidden="true">
                <path d="M22 14h20l-6 14h10L26 50l6-16H18z" fill="currentColor"/>
            </svg>
        `,
        defaultRules: {
            laps: 3,
            boostPoints: 3,
            hitPoints: 8,
            checkpointPoints: 1,
            finishBonus: [20, 12, 8, 5, 3, 2],
        },
    },
    cup_final: {
        id: 'cup_final',
        name: 'Cup Final',
        subtitle: 'Prestige showdown with bigger stakes',
        accent: '#ffd84a',
        icon: `
            <svg viewBox="0 0 64 64" aria-hidden="true">
                <path d="M20 16h24v8c0 6-5 11-12 11s-12-5-12-11z" fill="none" stroke="currentColor" stroke-width="4"/>
                <path d="M20 20H12c0 7 4 11 10 11M44 20h8c0 7-4 11-10 11M26 35v7l-8 8h28l-8-8v-7" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
        `,
        defaultRules: {
            laps: 5,
            prestigeMultiplier: 1.5,
        },
    },
};

const MODE_ORDER = Object.keys(MODE_DEFS);

function getModeDefinition(modeId = 'circuit') {
    return MODE_DEFS[modeId] || MODE_DEFS.circuit;
}

function buildModeConfig(modeId = 'circuit', overrides = {}) {
    const def = getModeDefinition(modeId);
    return {
        ...def,
        rules: {
            ...def.defaultRules,
            ...overrides,
        },
    };
}

export { MODE_DEFS, MODE_ORDER, getModeDefinition, buildModeConfig };
