import { strict as assert } from "node:assert";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteStorage } from "../../apps/server/src/storage/sqlite/adapter";
let dir = mkdtempSync(join(tmpdir(), "chopin-native-commit-"));
let child: ReturnType<typeof Bun.spawn> | undefined;
try {
	let extension = join(dir, "stop.dylib");
	let compiler = Bun.spawnSync([
		"clang",
		"-dynamiclib",
		"-Wall",
		"-Werror",
		"-lsqlite3",
		"scripts/local-proof/commit-stop.c",
		"-o",
		extension,
	]);
	assert.equal(compiler.exitCode, 0, compiler.stderr.toString());
	let path = join(dir, "state.sqlite");
	let store = new SqliteStorage(path);
	await store.migrate();
	await store.users.put({ id: "probe", login: "committed", avatarUrl: "", now: new Date(0) });
	await store.close();
	let processUnderTest = Bun.spawn([
		process.execPath,
		"scripts/local-proof/commit-child.ts",
		path,
		extension,
	], {
		stdout: "pipe",
		stderr: "pipe",
		env: { ...process.env, DYLD_INSERT_LIBRARIES: extension },
	});
	child = processUnderTest;
	let reader = processUnderTest.stdout.getReader();
	let timer: ReturnType<typeof setTimeout>;
	let first = await Promise.race([
		reader.read(),
		new Promise<never>((_, reject) => {
			timer = setTimeout(() => reject(Error("commit hook timeout")), 10000);
		}),
	]).finally(() => clearTimeout(timer!));
	if (first.done) throw Error(await new Response(processUnderTest.stderr).text());
	assert.equal(new TextDecoder().decode(first.value), "SQLITE_COMMIT_HOOK_ENTERED\n");
	child.kill("SIGKILL");
	await child.exited;
	assert.equal(child.signalCode, "SIGKILL");
	store = new SqliteStorage(path);
	await store.migrate();
	await store.health();
	assert.equal((await store.users.get("probe"))?.login, "committed");
	await store.users.put({ id: "probe", login: "replayed", avatarUrl: "", now: new Date(0) });
	await store.close();
	store = new SqliteStorage(path);
	await store.migrate();
	assert.equal((await store.users.get("probe"))?.login, "replayed");
	await store.health();
	await store.close();
	console.log(
		"PASS native COMMIT hook reached; killed before acknowledgment; old checkpoint intact; replay durable",
	);
} finally {
	if (child && child.exitCode === null) {
		child.kill("SIGKILL");
		await child.exited;
	}
	rmSync(dir, { recursive: true, force: true });
}
