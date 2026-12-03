import { SqliteStorage } from "../../apps/server/src/storage/sqlite/adapter";
let path = process.argv[2];
if (!path) throw Error("database required");
let store = new SqliteStorage(path);
await store.migrate();
await store.users.put({ id: "probe", login: "unacknowledged", avatarUrl: "", now: new Date(0) });
console.log("UNEXPECTED_ACK");
await store.close();
