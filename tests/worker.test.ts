// everything that works on a node server has to work the same way on a worker
process.env.TEST_SERVER = "worker";
await import("./game.test");

export {};
