// "npm run debug" runs the client all by itself, without a server
export const isOffline = import.meta.env.MODE === "offline";

// "npm run build:worker" makes a client for the cloudflare worker, where every room has its own connection (see room-socket.ts)
export const isWorker = import.meta.env.MODE === "worker";
