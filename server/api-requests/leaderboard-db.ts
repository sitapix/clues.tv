
import dotenv from "dotenv";
import {
    type LeaderboardPlayers, type LeaderboardPlayerSchema, type LeaderboardStatsSchema, LeaderboardType, NUM_LEADERBOARD_SPOTS, PLACEHOLDER_LEADERBOARD_PLAYERS,
    Player
} from "jparty-shared";
import { MongoClient } from "mongodb";

import { TelemetryEvent, sendTelemetryEvent } from "../misc/telemetry";
import { debugLog, LogCategory, LogVerbosity } from "../misc/log";

const MONGO_LEADERBOARD_DB_NAME = "leaderboard";
const MONGO_LEADERBOARD_STATS_COLLECTION_NAME = "stats";

// every leaderboard's stats are in the same collection. the all time leaderboard doesn't have a period
interface LeaderboardStatsDocument extends LeaderboardStatsSchema {
    type: LeaderboardType;
    periodStartMs?: number;
}

dotenv.config({ quiet: true });

const client: MongoClient | undefined = process.env.MONGO_CONNECTION_STRING ? new MongoClient(process.env.MONGO_CONNECTION_STRING) : undefined;
const useFakeLeaderboard = !!process.env.DEBUG_MODE || !client;

function createFakeLeaderboard(): LeaderboardPlayers {
    return PLACEHOLDER_LEADERBOARD_PLAYERS.slice(0, 5).map(schema => ({ ...schema }));
}

const fakeLeaderboards: Record<LeaderboardType, LeaderboardPlayers> = {
    [LeaderboardType.AllTime]: createFakeLeaderboard(),
    [LeaderboardType.Monthly]: createFakeLeaderboard(),
    [LeaderboardType.Weekly]: createFakeLeaderboard()
};

const fakeLeaderboardStats: Record<LeaderboardType, LeaderboardStatsSchema> = {
    [LeaderboardType.AllTime]: { gamesPlayed: 1252125, moneyEarned: 23523211 },
    [LeaderboardType.Monthly]: { gamesPlayed: 500, moneyEarned: 135212 },
    [LeaderboardType.Weekly]: { gamesPlayed: 23, moneyEarned: 10 }
};

// weekly and monthly leaderboards start over at the beginning of each week (on monday) and month. all times are in UTC
export function getLeaderboardPeriodStartMs(type: LeaderboardType, nowMs: number = Date.now()) {
    const now = new Date(nowMs);

    switch (type) {
        case LeaderboardType.Weekly:
            {
                const daysSinceMonday = (now.getUTCDay() + 6) % 7;
                return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysSinceMonday);
            }
        case LeaderboardType.Monthly:
            return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
        default:
            return 0;
    }
}

// the all time leaderboard doesn't have a period, so it also includes players that were recorded without a timestamp
function getPlayerFilter(type: LeaderboardType) {
    const periodStartMs = getLeaderboardPeriodStartMs(type);
    return periodStartMs ? { timestampMs: { $gte: periodStartMs } } : {};
}

function getStatsFilter(type: LeaderboardType) {
    const periodStartMs = getLeaderboardPeriodStartMs(type);
    return periodStartMs ? { type: type, periodStartMs: periodStartMs } : { type: type };
}

export async function getLeaderboardPlayers(type: LeaderboardType): Promise<LeaderboardPlayers | undefined> {
    if (useFakeLeaderboard) {
        return [...fakeLeaderboards[type]].sort((a, b) => b.score - a.score);
    }

    try {
        const db = client.db(MONGO_LEADERBOARD_DB_NAME);
        const leaderboard = db.collection<LeaderboardPlayerSchema>(type);

        return await leaderboard.find(getPlayerFilter(type)).sort({ score: -1 }).limit(NUM_LEADERBOARD_SPOTS).toArray();
    } catch (e) {
        console.error(e);
        return undefined;
    }
}

export async function getLeaderboardStats(type: LeaderboardType): Promise<LeaderboardStatsSchema | undefined> {
    if (useFakeLeaderboard) {
        return fakeLeaderboardStats[type];
    }

    try {
        const db = client.db(MONGO_LEADERBOARD_DB_NAME);
        const stats = db.collection<LeaderboardStatsDocument>(MONGO_LEADERBOARD_STATS_COLLECTION_NAME);

        const statsSchema = await stats.findOne(getStatsFilter(type));

        return { gamesPlayed: statsSchema?.gamesPlayed || 0, moneyEarned: statsSchema?.moneyEarned || 0 };
    } catch (e) {
        console.error(e);
        return undefined;
    }
}

// record a completed game onto each leaderboard's running stats
export async function recordLeaderboardGameStats(moneyEarned: number) {
    if (useFakeLeaderboard) {
        for (const type of Object.values(LeaderboardType)) {
            fakeLeaderboardStats[type].gamesPlayed++;
            fakeLeaderboardStats[type].moneyEarned += moneyEarned;
        }

        return;
    }

    for (const type of Object.values(LeaderboardType)) {
        try {
            const db = client.db(MONGO_LEADERBOARD_DB_NAME);
            const stats = db.collection<LeaderboardStatsDocument>(MONGO_LEADERBOARD_STATS_COLLECTION_NAME);

            await stats.updateOne(getStatsFilter(type), { $inc: { gamesPlayed: 1, moneyEarned: moneyEarned } }, { upsert: true });
        } catch (e) {
            console.error(e);
        }
    }
}

export async function addNewLeaderboardPlayer(player: Player, sessionName?: string) {
    const newLeaderboardPlayer: LeaderboardPlayerSchema = {
        name: player.name,
        score: player.score,
        timestampMs: Date.now()
    };

    const allTimeSpot = await updateLeaderboard(LeaderboardType.AllTime, newLeaderboardPlayer, sessionName);
    const monthlySpot = await updateLeaderboard(LeaderboardType.Monthly, newLeaderboardPlayer, sessionName);
    const weeklySpot = await updateLeaderboard(LeaderboardType.Weekly, newLeaderboardPlayer, sessionName);

    if (allTimeSpot) {
        player.claimedLeaderboardSpot = { type: LeaderboardType.AllTime, spot: allTimeSpot };
    }
    else if (monthlySpot) {
        player.claimedLeaderboardSpot = { type: LeaderboardType.Monthly, spot: monthlySpot };
    }
    else if (weeklySpot) {
        player.claimedLeaderboardSpot = { type: LeaderboardType.Weekly, spot: weeklySpot };
    }
}

async function updateLeaderboard(type: LeaderboardType, newLeaderboardPlayer: LeaderboardPlayerSchema, sessionName?: string): Promise<number | undefined> {
    if (useFakeLeaderboard) {
        const insertedPlayer = { ...newLeaderboardPlayer };
        const fakeLeaderboard = fakeLeaderboards[type];

        fakeLeaderboard.push(insertedPlayer);
        fakeLeaderboard.sort((a, b) => b.score - a.score);
        fakeLeaderboard.splice(NUM_LEADERBOARD_SPOTS);

        const spotIndex = fakeLeaderboard.indexOf(insertedPlayer);
        return (spotIndex >= 0) ? (spotIndex + 1) : undefined;
    }

    try {
        const db = client.db(MONGO_LEADERBOARD_DB_NAME);
        const leaderboard = db.collection<LeaderboardPlayerSchema>(type);

        // add the new player to the leaderboard optimistically
        // (insert a copy, because mongo adds an _id to whatever we give it and this player may be on their way to multiple leaderboards)
        const insertResult = await leaderboard.insertOne({ ...newLeaderboardPlayer });

        const leaderboardPlayerSchemas = await leaderboard.find(getPlayerFilter(type)).sort({ score: 1 }).toArray();

        if (!leaderboardPlayerSchemas.length) {
            debugLog(LogCategory.Leaderboard, `didn't find any leaderboard players for leaderboard type: ${type}`, LogVerbosity.Normal);
            return undefined;
        }

        // eliminate as many players from the leaderboard as needed to get back to our desired number of leaderboard spots
        // our array of leaderboard players is sorted in ascending order so the players on the bubble will be at the beginning of the array
        const numEliminatedLeaderboardPlayers = Math.max(0, leaderboardPlayerSchemas.length - NUM_LEADERBOARD_SPOTS);

        for (const { _id } of leaderboardPlayerSchemas.slice(0, numEliminatedLeaderboardPlayers)) {
            await leaderboard.deleteOne({ _id });
        }

        if (!sessionName) {
            return undefined;
        }

        const newPlayerIndex = leaderboardPlayerSchemas.findIndex(schema => schema._id.equals(insertResult.insertedId));
        if (newPlayerIndex < numEliminatedLeaderboardPlayers) {
            return undefined;
        }

        const leaderboardSpot = leaderboardPlayerSchemas.length - newPlayerIndex;

        sendTelemetryEvent(TelemetryEvent.LeaderboardChange, sessionName, {
            player_name: newLeaderboardPlayer.name,
            leaderboard_type: type,
            leaderboard_spot: leaderboardSpot,
            leaderboard_score: newLeaderboardPlayer.score
        });

        return leaderboardSpot;
    } catch (e) {
        console.error(e);
        return undefined;
    }
}

async function clearLeaderboard(type: LeaderboardType) {
    if (useFakeLeaderboard) {
        fakeLeaderboards[type] = createFakeLeaderboard();
        fakeLeaderboardStats[type] = { gamesPlayed: 0, moneyEarned: 0 };
        return;
    }

    try {
        const db = client.db(MONGO_LEADERBOARD_DB_NAME);
        const leaderboard = db.collection<LeaderboardPlayerSchema>(type);

        await leaderboard.deleteMany();

        const stats = db.collection<LeaderboardStatsDocument>(MONGO_LEADERBOARD_STATS_COLLECTION_NAME);
        await stats.updateOne(getStatsFilter(type), { $set: { gamesPlayed: 0, moneyEarned: 0 } }, { upsert: true });
    } catch (e) {
        console.error(e);
    }
}

export async function resetLeaderboard() {
    await clearLeaderboard(LeaderboardType.AllTime);
    await clearLeaderboard(LeaderboardType.Monthly);
    await clearLeaderboard(LeaderboardType.Weekly);

    for (const schema of PLACEHOLDER_LEADERBOARD_PLAYERS) {
        const placeholderLeaderboardPlayer = { ...schema, timestampMs: Date.now() };

        await updateLeaderboard(LeaderboardType.AllTime, placeholderLeaderboardPlayer);
        await updateLeaderboard(LeaderboardType.Monthly, placeholderLeaderboardPlayer);
        await updateLeaderboard(LeaderboardType.Weekly, placeholderLeaderboardPlayer);
    }
}