/* Test-only dyld interposition; production adapter and SQLite runtime stay unchanged. */
#include <sqlite3.h>
#include <unistd.h>
#include <signal.h>
#include <string.h>
static int stop_commit(void *unused) {
  (void)unused;
  const char marker[] = "SQLITE_COMMIT_HOOK_ENTERED\n";
  write(STDOUT_FILENO, marker, sizeof(marker)-1);
  raise(SIGSTOP);
  return 0;
}
static void arm(sqlite3 *db, const char *sql) {
  if (sql && strcmp(sql, "COMMIT") == 0) sqlite3_commit_hook(db, stop_commit, 0);
}
static int wrap_exec(sqlite3 *db, const char *sql, int (*cb)(void*,int,char**,char**), void *p, char **err) {
  arm(db,sql); return sqlite3_exec(db,sql,cb,p,err);
}
static int wrap_prepare(sqlite3 *db,const char *sql,int n,sqlite3_stmt **s,const char **tail) {
  arm(db,sql); return sqlite3_prepare_v2(db,sql,n,s,tail);
}
static int wrap_prepare3(sqlite3 *db,const char *sql,int n,unsigned flags,sqlite3_stmt **s,const char **tail) {
  arm(db,sql); return sqlite3_prepare_v3(db,sql,n,flags,s,tail);
}
#define INTERPOSE(replacement, original) \
__attribute__((used)) static struct { const void *replacement; const void *original; } pair_##original \
__attribute__((section("__DATA,__interpose"))) = { (const void *)&replacement, (const void *)&original };
INTERPOSE(wrap_exec,sqlite3_exec)
INTERPOSE(wrap_prepare,sqlite3_prepare_v2)
INTERPOSE(wrap_prepare3,sqlite3_prepare_v3)
