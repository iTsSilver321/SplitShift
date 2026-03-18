import { CAR_PROFILES } from './vehicle.js';
import { buildModeConfig } from './modes.js';

const CAREER_STORAGE_KEY = 'splitshift_career_v1';

const CAREER_LEAGUES = [
    {
        id: 'rookie',
        name: 'Rookie Division',
        shortName: 'Rookie',
        accent: '#5ca8ff',
        badge: 'R1',
        summary: 'Street-born machinery, close packs, and a first shot at the SplitShift ladder.',
        unlocksLeague: 'club',
    },
    {
        id: 'club',
        name: 'Club Series',
        shortName: 'Club',
        accent: '#00d084',
        badge: 'C2',
        summary: 'Sharper grids, tighter margins, and the first real money races.',
        unlocksLeague: 'pro',
    },
    {
        id: 'pro',
        name: 'Pro Circuit',
        shortName: 'Pro',
        accent: '#ff874a',
        badge: 'P3',
        summary: 'Serious pace, broadcast pressure, and real championship stakes.',
        unlocksLeague: 'elite',
    },
    {
        id: 'elite',
        name: 'Elite League',
        shortName: 'Elite',
        accent: '#cf66ff',
        badge: 'E4',
        summary: 'Big aero, brutal consistency, and the fastest rivals in the field.',
        unlocksLeague: 'finals',
    },
    {
        id: 'finals',
        name: 'SplitShift Finals',
        shortName: 'Finals',
        accent: '#ffd84a',
        badge: 'S5',
        summary: 'The peak of the career ladder. Every event should feel televised.',
        unlocksLeague: null,
    },
];

const CAREER_EVENTS = [
    {
        id: 'rookie-opener',
        leagueId: 'rookie',
        name: 'Grid Ignition',
        trackId: 'oval',
        modeId: 'circuit',
        allowedClasses: ['D', 'C'],
        aiCount: 5,
        rewards: { win: 450, podium: 320, finish: 220 },
        presentationTheme: 'grid',
    },
    {
        id: 'rookie-sector',
        leagueId: 'rookie',
        name: 'Sector Sprint',
        trackId: 'monza',
        modeId: 'checkpoint_rush',
        allowedClasses: ['D', 'C'],
        aiCount: 5,
        rules: { timeLimit: 95 },
        rewards: { win: 520, podium: 360, finish: 250 },
        presentationTheme: 'velocity',
    },
    {
        id: 'rookie-cup',
        leagueId: 'rookie',
        name: 'Rookie Cup Final',
        trackId: 'silverstone',
        modeId: 'cup_final',
        allowedClasses: ['D', 'C'],
        aiCount: 5,
        rules: { laps: 4 },
        rewards: { win: 700, podium: 480, finish: 320 },
        presentationTheme: 'finale',
    },
    {
        id: 'club-time-attack',
        leagueId: 'club',
        name: 'Club Time Attack',
        trackId: 'silverstone',
        modeId: 'time_trial',
        allowedClasses: ['C', 'B'],
        aiCount: 5,
        rewards: { win: 650, podium: 460, finish: 300 },
        presentationTheme: 'chrono',
    },
    {
        id: 'club-elimination',
        leagueId: 'club',
        name: 'Cutline Pressure',
        trackId: 'oval',
        modeId: 'elimination',
        allowedClasses: ['C', 'B'],
        aiCount: 5,
        rewards: { win: 760, podium: 520, finish: 340 },
        presentationTheme: 'elimination',
    },
    {
        id: 'club-cup',
        leagueId: 'club',
        name: 'Club Cup Final',
        trackId: 'monza',
        modeId: 'cup_final',
        allowedClasses: ['C', 'B'],
        aiCount: 5,
        rewards: { win: 900, podium: 620, finish: 420 },
        presentationTheme: 'finale',
    },
    {
        id: 'pro-battle',
        leagueId: 'pro',
        name: 'Impact Protocol',
        trackId: 'monza',
        modeId: 'battle_race',
        allowedClasses: ['B', 'A'],
        aiCount: 5,
        rewards: { win: 980, podium: 700, finish: 460 },
        presentationTheme: 'combat',
    },
    {
        id: 'pro-precision',
        leagueId: 'pro',
        name: 'Precision Run',
        trackId: 'silverstone',
        modeId: 'time_trial',
        allowedClasses: ['B', 'A'],
        aiCount: 5,
        rules: { laps: 3 },
        rewards: { win: 1100, podium: 760, finish: 520 },
        presentationTheme: 'chrono',
    },
    {
        id: 'pro-cup',
        leagueId: 'pro',
        name: 'Pro Cup Final',
        trackId: 'oval',
        modeId: 'cup_final',
        allowedClasses: ['B', 'A'],
        aiCount: 5,
        rewards: { win: 1280, podium: 880, finish: 580 },
        presentationTheme: 'finale',
    },
    {
        id: 'elite-gauntlet',
        leagueId: 'elite',
        name: 'Elite Gauntlet',
        trackId: 'silverstone',
        modeId: 'elimination',
        allowedClasses: ['A', 'S'],
        aiCount: 5,
        rules: { eliminationInterval: 18 },
        rewards: { win: 1450, podium: 980, finish: 620 },
        presentationTheme: 'elimination',
    },
    {
        id: 'elite-velocity',
        leagueId: 'elite',
        name: 'Velocity Index',
        trackId: 'monza',
        modeId: 'circuit',
        allowedClasses: ['A', 'S'],
        aiCount: 5,
        rules: { laps: 4 },
        rewards: { win: 1500, podium: 1040, finish: 680 },
        presentationTheme: 'grid',
    },
    {
        id: 'elite-cup',
        leagueId: 'elite',
        name: 'Elite Cup Final',
        trackId: 'oval',
        modeId: 'cup_final',
        allowedClasses: ['A', 'S'],
        aiCount: 5,
        rules: { laps: 5 },
        rewards: { win: 1750, podium: 1180, finish: 760 },
        presentationTheme: 'finale',
    },
    {
        id: 'finals-qualifier',
        leagueId: 'finals',
        name: 'Finals Qualifier',
        trackId: 'monza',
        modeId: 'time_trial',
        allowedClasses: ['S'],
        aiCount: 5,
        rules: { laps: 3 },
        rewards: { win: 1800, podium: 1220, finish: 780 },
        presentationTheme: 'chrono',
    },
    {
        id: 'finals-showdown',
        leagueId: 'finals',
        name: 'Broadcast Showdown',
        trackId: 'silverstone',
        modeId: 'battle_race',
        allowedClasses: ['S'],
        aiCount: 5,
        rewards: { win: 2000, podium: 1360, finish: 900 },
        presentationTheme: 'combat',
    },
    {
        id: 'finals-crown',
        leagueId: 'finals',
        name: 'Crown Race',
        trackId: 'oval',
        modeId: 'cup_final',
        allowedClasses: ['S'],
        aiCount: 5,
        rules: { laps: 6, prestigeMultiplier: 2.0 },
        rewards: { win: 2400, podium: 1600, finish: 1000 },
        presentationTheme: 'finale',
    },
].map((event) => ({
    ...event,
    mode: buildModeConfig(event.modeId, event.rules),
}));

const LEAGUE_BY_ID = Object.fromEntries(CAREER_LEAGUES.map((league) => [league.id, league]));
const EVENT_BY_ID = Object.fromEntries(CAREER_EVENTS.map((event) => [event.id, event]));

function getDefaultCareerState() {
    return {
        credits: 450,
        ownedCarIds: ['starter'],
        equippedCarId: 'starter',
        unlockedLeagueId: 'rookie',
        completedEvents: {},
        cupStandings: {},
        bestTimes: {},
        medals: {},
        stars: 0,
        totalRaces: 0,
        totalWins: 0,
    };
}

function loadCareerState() {
    const raw = localStorage.getItem(CAREER_STORAGE_KEY);
    if (!raw) return getDefaultCareerState();

    try {
        const parsed = JSON.parse(raw);
        const base = getDefaultCareerState();
        return {
            ...base,
            ...parsed,
            ownedCarIds: Array.from(new Set([...(base.ownedCarIds || []), ...(parsed.ownedCarIds || [])])),
            completedEvents: { ...base.completedEvents, ...(parsed.completedEvents || {}) },
            cupStandings: { ...base.cupStandings, ...(parsed.cupStandings || {}) },
            bestTimes: { ...base.bestTimes, ...(parsed.bestTimes || {}) },
            medals: { ...base.medals, ...(parsed.medals || {}) },
        };
    } catch (error) {
        console.warn('Failed to parse career save, resetting.', error);
        return getDefaultCareerState();
    }
}

function saveCareerState(state) {
    localStorage.setItem(CAREER_STORAGE_KEY, JSON.stringify(state));
    return state;
}

function resetCareerState() {
    const next = getDefaultCareerState();
    saveCareerState(next);
    return next;
}

function getLeagueDefinition(leagueId) {
    return LEAGUE_BY_ID[leagueId] || CAREER_LEAGUES[0];
}

function getEventDefinition(eventId) {
    return EVENT_BY_ID[eventId] || null;
}

function getLeagueEvents(leagueId) {
    return CAREER_EVENTS.filter((event) => event.leagueId === leagueId);
}

function getUnlockedLeagueIndex(state) {
    return Math.max(0, CAREER_LEAGUES.findIndex((league) => league.id === state.unlockedLeagueId));
}

function isLeagueUnlocked(state, leagueId) {
    return CAREER_LEAGUES.findIndex((league) => league.id === leagueId) <= getUnlockedLeagueIndex(state);
}

function isEventUnlocked(state, eventId) {
    const event = getEventDefinition(eventId);
    if (!event || !isLeagueUnlocked(state, event.leagueId)) return false;

    if (event.modeId !== 'cup_final') return true;

    const regularEvents = getLeagueEvents(event.leagueId).filter((item) => item.modeId !== 'cup_final');
    return regularEvents.every((item) => state.completedEvents[item.id]?.completed);
}

function getCareerOverview(state) {
    const unlockedLeagueIndex = getUnlockedLeagueIndex(state);
    return {
        currentLeague: CAREER_LEAGUES[unlockedLeagueIndex],
        unlockedLeagueIndex,
        availableLeagues: CAREER_LEAGUES.slice(0, unlockedLeagueIndex + 1),
        nextLeague: CAREER_LEAGUES[unlockedLeagueIndex + 1] || null,
        garageValue: state.ownedCarIds.reduce((total, carId) => total + (CAR_PROFILES[carId]?.price || 0), 0),
    };
}

function canAffordCar(state, carId) {
    const car = CAR_PROFILES[carId];
    if (!car) return false;
    return state.credits >= (car.price || 0);
}

function canCareerUseCar(state, carId) {
    const car = CAR_PROFILES[carId];
    if (!car) return false;
    return isLeagueUnlocked(state, car.careerAvailability || 'rookie');
}

function canBuyCar(state, carId) {
    const car = CAR_PROFILES[carId];
    if (!car) return { ok: false, reason: 'Unknown car' };
    if (state.ownedCarIds.includes(carId)) return { ok: false, reason: 'Already owned' };
    if (!canCareerUseCar(state, carId)) return { ok: false, reason: `Reach ${getLeagueDefinition(car.careerAvailability).name}` };
    if (!canAffordCar(state, carId)) return { ok: false, reason: 'Not enough credits' };
    return { ok: true, reason: '' };
}

function buyCar(state, carId) {
    const purchase = canBuyCar(state, carId);
    if (!purchase.ok) {
        return { state, success: false, reason: purchase.reason };
    }

    const car = CAR_PROFILES[carId];
    const next = {
        ...state,
        credits: Math.max(0, state.credits - car.price),
        ownedCarIds: [...state.ownedCarIds, carId],
    };

    saveCareerState(next);
    return { state: next, success: true, reason: '' };
}

function equipCar(state, carId) {
    if (!state.ownedCarIds.includes(carId)) {
        return { state, success: false };
    }

    const next = {
        ...state,
        equippedCarId: carId,
    };
    saveCareerState(next);
    return { state: next, success: true };
}

function getFinishCredits(rewardTable, finishPosition) {
    if (finishPosition === 1) return rewardTable.win;
    if (finishPosition <= 3) return rewardTable.podium;
    return rewardTable.finish;
}

function getMedalForPosition(position) {
    if (position === 1) return 'gold';
    if (position === 2) return 'silver';
    if (position === 3) return 'bronze';
    return 'finish';
}

function getStarsForPosition(position) {
    if (position === 1) return 3;
    if (position <= 3) return 2;
    return 1;
}

function applyCareerEventResult(state, eventId, result) {
    const event = getEventDefinition(eventId);
    if (!event) {
        return {
            state,
            summary: null,
        };
    }

    const finishPosition = Math.max(1, result.finishPosition || 1);
    const creditsEarned = getFinishCredits(event.rewards, finishPosition);
    const medal = getMedalForPosition(finishPosition);
    const starsEarned = getStarsForPosition(finishPosition);
    const timeKey = `${event.trackId}:${event.modeId}`;
    const previousBestTime = state.bestTimes[timeKey] ?? Infinity;
    const raceTime = result.raceTime ?? Infinity;
    const isRecord = raceTime < previousBestTime;

    const next = {
        ...state,
        credits: state.credits + creditsEarned,
        totalRaces: state.totalRaces + 1,
        totalWins: state.totalWins + (finishPosition === 1 ? 1 : 0),
        stars: state.stars + starsEarned,
        completedEvents: {
            ...state.completedEvents,
            [eventId]: {
                completed: true,
                bestFinish: Math.min(finishPosition, state.completedEvents[eventId]?.bestFinish ?? Infinity),
                lastFinish: finishPosition,
                bestTime: Math.min(raceTime, state.completedEvents[eventId]?.bestTime ?? Infinity),
                stars: Math.max(starsEarned, state.completedEvents[eventId]?.stars ?? 0),
                medal,
            },
        },
        medals: {
            ...state.medals,
            [eventId]: medal,
        },
        bestTimes: isFinite(raceTime) ? {
            ...state.bestTimes,
            [timeKey]: Math.min(raceTime, previousBestTime),
        } : { ...state.bestTimes },
        cupStandings: {
            ...state.cupStandings,
            ...(event.modeId === 'cup_final'
                ? {
                    [eventId]: {
                        finishPosition,
                        points: result.seriesPoints || Math.max(0, 10 - finishPosition),
                    },
                }
                : {}),
        },
    };

    const unlocks = [];
    if (event.modeId === 'cup_final' && finishPosition <= 3) {
        const league = getLeagueDefinition(event.leagueId);
        if (league.unlocksLeague && !isLeagueUnlocked(next, league.unlocksLeague)) {
            next.unlockedLeagueId = league.unlocksLeague;
            unlocks.push({
                type: 'league',
                id: league.unlocksLeague,
                label: getLeagueDefinition(league.unlocksLeague).name,
            });
        }
    }

    saveCareerState(next);

    return {
        state: next,
        summary: {
            finishPosition,
            creditsEarned,
            seriesPoints: result.seriesPoints || Math.max(0, 10 - finishPosition),
            newUnlocks: unlocks,
            medals: [medal],
            starsEarned,
            recordFlags: isRecord ? ['track_record'] : [],
        },
    };
}

function getCareerEventList(state, leagueId = state.unlockedLeagueId) {
    return getLeagueEvents(leagueId).map((event) => ({
        ...event,
        unlocked: isEventUnlocked(state, event.id),
        completed: !!state.completedEvents[event.id]?.completed,
        bestFinish: state.completedEvents[event.id]?.bestFinish ?? null,
        stars: state.completedEvents[event.id]?.stars ?? 0,
    }));
}

function getAvailableGarageCars(state) {
    return Object.values(CAR_PROFILES).map((car) => ({
        ...car,
        owned: state.ownedCarIds.includes(car.id),
        equipped: state.equippedCarId === car.id,
        canUse: canCareerUseCar(state, car.id),
        canAfford: canAffordCar(state, car.id),
    }));
}

export {
    CAREER_STORAGE_KEY,
    CAREER_LEAGUES,
    CAREER_EVENTS,
    getDefaultCareerState,
    loadCareerState,
    saveCareerState,
    resetCareerState,
    getLeagueDefinition,
    getEventDefinition,
    getLeagueEvents,
    getUnlockedLeagueIndex,
    isLeagueUnlocked,
    isEventUnlocked,
    getCareerOverview,
    canBuyCar,
    buyCar,
    equipCar,
    applyCareerEventResult,
    getCareerEventList,
    getAvailableGarageCars,
};
