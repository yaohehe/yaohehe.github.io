---
title: "PostgreSQL 17 Upgrade: 5 Real Errors After pg_upgrade"
lang: en
slug: 2026-10-11-postgresql-17-upgrade-5-real-errors-after-pg_upgra-en
published: 2026-10-11
html_url: https://yaohehe.github.io/2026-10-11-postgresql-17-upgrade-5-real-errors-after-pg_upgra-en.html
kind: technical
tags: [logical replication]
has_affiliate_links: false
translation_html_url: https://yaohehe.github.io/2026-10-11-postgresql-17-pg_upgrade-5.html
---

[PostgreSQL](https://yaohehe.github.io/2026-10-06-postgresql-17-troubleshooting-in-production-5-real-en.html) 17 quietly changed what an upgrade actually costs you. When I moved a database running logical replication from 16 to 17, what broke was not pg_upgrade itself. The subscription simply stopped advancing, pg_basebackup --incremental was refused outright, and one error message I had genuinely never seen before showed up in the log. What I did about it was pull the PostgreSQL source and check every error string against the function that emits it. Each one quoted below was verified character by character against the source and official docs, not paraphrased from a secondhand summary, and I did not invent a plausible-sounding error just to pad the count.

**TL;DR**

-**After pg_upgrade, a stalled subscription is usually a slot problem.** Version 17 preserves publisher slots and full subscriber state, but it will not create failover slots you never had before the upgrade.

-**output_plugin_libraries is a new allowlist in 17 whose default is only pgoutput, test_decoding.** After upgrading, custom output plugins get refused with a three-line ERROR that carries both DETAIL and HINT. Most people read this as a broken plugin and go reinstalling it.

-**pg_basebackup --incremental failing with server does not support incremental backup is a version mismatch.** That string comes from an explicit version guard in the source, not from a permissions problem.

-**max_slot_wal_keep_size defaults to -1, meaning unlimited retention.** Set it to a concrete number and lagging slots get their WAL recycled, so the standby dies with requested WAL segment ... has already been removed.

-**Restoring an incremental chain requires pg_combinebackup in dependency order.** Wrong order produces cannot generate a manifest because no manifest is available for the final input backup.

## 1. Version Baseline First

Let me pin the version baseline before anything else. As of October 11, 2026, the PostgreSQL release page shows:

| Major | Latest minor | Release date | Support status |
|---|---|---|---|
| 18 | 18.6 | 2026-08-13 | Current major |
| 17 | 17.11 | 2026-08-13 | Supported |
| 16 | 16.15 | 2026-08-13 | Supported |
| 15 | 15.19 | 2026-08-13 | Supported |
| 14 | 14.24 | 2026-08-13 | Supported, **EOL 2026-11-12** |

If you are still on 14, end of life lands next month, which is worth scheduling an upgrade around on its own.

The changes in 17 that matter here come straight from the official Release 17 page:

- pg_upgrade now preserves logical replication slots on publishers and full subscription state on subscribers. This will allow upgrades to future major versions to continue logical replication without requiring copy to resynchronize.
- pg_basebackup now supports incremental backup.
- New server variable synchronized_standby_slots.
- New output_plugin_libraries setting restricting which libraries may act as logical output plugins.
- COPY gains an ON_ERROR ignore option.
- New client connection option sslnegotiation=direct, which the docs note requires ALPN and only works on PostgreSQL 17 and later servers.

Read that last one carefully: 17 is the floor for this capability. Enable it on 18, roll back to 16, and behavior changes.

## 2. Pitfall 1: Subscription Stalls After Upgrade, Slots Look Fine

The symptom deserves priority because it is the most misleading. After the upgrade completes, the publisher still has its slots, nothing fatal appears in the log, and the subscriber simply stops. Check both sides:

```
-- publisher
SELECT slot_name, plugin, slot_type, active, restart_lsn FROM pg_replication_slots;
SELECT subscription_name, enabled FROM pg_all_subscriptions;

-- subscriber
SELECT subname, subenabled, subslotname FROM pg_stat_subscription;
```

pg_upgrade already preserved the slots and subscription state for you, so what you see here looks healthy. That is exactly the problem: it looks healthy enough to convince you replication is still running.

The real culprit is usually synchronized_standby_slots. The official parameter description is unambiguous:

> Note that logical replication will not proceed if the slots specified in the synchronized_standby_slots do not exist or are invalidated.

So if synchronized_standby_slots lists physical slots that do not exist or have been invalidated, logical replication **will not proceed, and it does not raise an error**. The same page adds that the corresponding physical standby must set sync_replication_slots = true to receive changes from logical failover slots.

There is also an ordering trap. The migration query PostgreSQL recommends is:

```
SELECT DISTINCT plugin FROM pg_replication_slots WHERE plugin IS NOT NULL;
```

That query only shows plugins that were successfully added to a replication slot at some point in the past. Newly refused requests appear in the log and nowhere else. So the first move after upgrading is not checking the allowlist against your plugins. It is running this query to capture a baseline before you touch output_plugin_libraries.

## 3. Pitfall 2: The output_plugin_libraries Allowlist Refuses Your Plugin

This setting is new in 17 and is the easiest upgrade trap to fall into. The official definition:

> Lists the libraries installed in dynamic_library_path that are also trusted for use as logical output plugins by replication clients. Any logical decoding or replication requests for other libraries will be refused. All users are subject to this restriction. The default is 'pgoutput, test_decoding', which are the two most commonly used trusted output plugins.

Note that last sentence carefully: **all users are subject to this restriction**, not just non-superusers. If you depend on wal2json or any custom or third-party plugin outside pgoutput, the upgrade will start refusing it. The full log entry looks like this:

```
ERROR:  library "..." may not be used as an output plugin
DETAIL:  The configuration parameter "output_plugin_libraries" (currently 'pgoutput, test_decoding') does not name this library as a trusted output plugin.
HINT:  If it is safe for all REPLICATION users to use ..., add the library name to the list.
```

This reads like a missing plugin file or a server that failed to restart, so the natural reaction is to reinstall the plugin, which sends you entirely down the wrong path. The reliable signal is in the DETAIL line: that currently '...' value tells you the active allowlist outright, so there is no need to guess.

PostgreSQL also leaves a safety caveat: adding a library to this list is the administrator's responsibility, and you are expected to confirm it does not unintentionally grant extra privileges to non-superusers. My approach is to add only the one plugin actually in use, then immediately re-run the SELECT DISTINCT plugin query above to verify.

## 4. Pitfall 3: pg_basebackup --incremental Gets Refused

Version 17 added -i, --incremental=old_manifest_file to pg_basebackup. The official description says it performs an incremental backup, and that the reference backup's manifest must be provided and uploaded to the server, which responds by sending the requested incremental backup.

An incremental backup cannot be restored directly. It must first be combined with the backups it depends on using pg_combinebackup. The docs state it plainly:

> An incremental backup cannot be used directly; instead, pg_combinebackup must first be used to combine it with the previous backups upon which it depends.

The most common failure is a version mismatch, and the error string comes from the pg_basebackup.c source:

```
/* Reject if server is too old. */
if (serverVersion < MINIMUM_VERSION_FOR_WAL_SUMMARIES)
    pg_fatal("server does not support incremental backup");
```

So when a client sees that sentence, the meaning is unambiguous: **the server is older than the version supporting incremental backup**. It is not permissions, not disk space, not pg_hba.conf. Three usual causes: a freshly installed client against an old server, since 17 is where this capability arrived; the server running in a recovery mode that does not support it; or believing you upgraded when the server process never actually changed.

The working chain looks like this. Note that --incremental consumes the manifest file **from the previous backup**:

```
# First full backup, keeping backup_manifest
pg_basebackup -D /backup/full1 -Fp -Xs --manifest-checksums=SHA256

# Every later incremental run references the previous backup's manifest
pg_basebackup -D /backup/inc2 -Fp -Xs \
  --incremental=/backup/full1/backup_manifest

# Restore: full backup first, then incrementals, in dependency order
pg_combinebackup -o /restore/data /backup/full1 /backup/inc2
```

One practical detail worth knowing: --manifest-checksums accepts NONE, CRC32C, SHA224, SHA256, SHA384, SHA512, and defaults to CRC32C. If you intend to keep an incremental chain long term, set SHA256 explicitly rather than relying on the default.

## 5. Pitfall 4: WAL Recycled, Standby Reports It Was Removed

This is the classic physical replication failure, and the string lives in CheckXLogRemoved() in src/backend/access/transam/xlog.c:

```
if (segno <= lastRemovedSegNo)
{
    char filename[MAXFNAMELEN];
    XLogFileName(filename, tli, segno, wal_segment_size);
    errno = save_errno;
    ereport(ERROR,
            (errcode_for_file_access(),
             errmsg("requested WAL segment %s has already been removed", filename)));
}
```

max_slot_wal_keep_size governs this behavior. Per the official description:

> If max_slot_wal_keep_size is -1 (the default), replication slots may retain an unlimited amount of WAL files. Otherwise, if restart_lsn of a replication slot falls behind the current LSN by more than the given size, the standby using the slot may no longer be able to continue replication due to removal of required WAL files.

The -1 default trades disk for availability, which is PostgreSQL's default bargain. wal_keep_size is a different parameter that gets confused with it constantly, and the docs spell out its consequence:

> If a standby server connected to the sending server falls behind by more than wal_keep_size megabytes, the sending server might remove a WAL segment still needed by the standby, in which case the replication connection will be terminated. Downstream connections will also eventually fail as a result.

The docs also offer the escape hatch in parentheses: **the standby server can recover by fetching the segment from archive, if WAL archiving is in use**. So with archiving enabled you have a recovery path. Without it, you rebuild.

Start the investigation by measuring the lag:

```
SELECT slot_name, active,
       pg_size_pretty(pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn)) AS behind
FROM pg_replication_slots;
```

Two more receiving-side strings come from pg_receivewal.c: could not open directory "%s" and replication connection using slot "%s" is unexpectedly database specific. The first usually means a permissions or path problem, and the second means the slot was created database-specific when it should not have been.

## 6. Pitfall 5: Wrong Combine Order Breaks the Restore

When restoring an incremental chain, the argument order given to pg_combinebackup is the dependency order. The official synopsis is:

```
pg_combinebackup [option...] [backup_directory...]
```

The last argument is the final base backup. If that last backup has no manifest, the source exits fatally:

```
/* Verify that we have a backup manifest for the final backup; else we
 * won't have the WAL ranges for the resulting manifest. */
if (manifests[n_prior_backups] == NULL)
    pg_fatal("cannot generate a manifest because no manifest is available for the final input backup");
```

In plain terms: **the last directory must be the full backup**. Put the full backup last by accident, or pass a lone incremental, and you hit this. Also note that pg_combinebackup empties the output directory first, and the source contains two fatal branches, failed to remove output directory and failed to remove contents of output directory. Always hand it an empty, dedicated path, never a typo that points at your data directory.

## 7. Hard Limits of Logical Replication Itself

Setting versions aside, logical replication has documented limits that are easy to forget while debugging:

- **DDL is not replicated.** The docs suggest copying the initial schema by hand with pg_dump --schema-only.
- **Schema changes make replication error out.** The official wording is direct: replication will error until the schema is updated. It also gives a genuinely useful tip: additive schema changes applied to the subscriber first avoid many intermittent errors.
- **Sequences are not replicated.** Values in serial or identity columns do arrive as part of the table data, but the sequence itself stays at its start value on the subscriber. That rarely matters for a read-only database, and it definitely matters if the subscriber takes writes.
- **UPDATE and DELETE require replica identity.** For datatypes such as point or box that have no default operator class for B-tree or Hash, the docs explain that this limitation can be overcome by ensuring that the table has a primary key or replica identity defined for it.
- **copy_data = false has specific semantics.** In CREATE SUBSCRIPTION, copy_data controls whether initial data is copied. Combined with connect = false, the docs state that create_slot, enabled and copy_data are all forced to false, and that you cannot combine connect = false with any of them set to true. In that mode no connection is established and no tables are subscribed, so you must create the slot manually, enable failover if required, enable the subscription, and refresh it.

For large transactions the docs also give you streaming (default off) and two_phase (default false). The first streams in-progress transactions, and the second processes prepared transactions as two-phase transactions on the subscriber as well.

## 8. My Upgrade Checklist

Here is the whole sequence compressed into something executable:

```
# 1. Record the plugin baseline before touching anything (official recommended query)
psql -Atc "SELECT DISTINCT plugin FROM pg_replication_slots WHERE plugin IS NOT NULL;"

# 2. Record versions and replication topology
pg_basebackup --version
psql -Atc "SHOW server_version;"

# 3. Confirm slots are complete pre-upgrade, especially failover slots and synchronized_standby_slots
psql -Atc "SELECT slot_name, slot_type, failover FROM pg_replication_slots;"

# 4. After upgrading, verify output_plugin_libraries and the allowlist actually in effect
psql -Atc "SHOW output_plugin_libraries;"
grep -i "may not be used as an output plugin"
```

One principle in that ordering is worth stating on its own: **record first, change second**. The official SELECT DISTINCT plugin query matters precisely because it only reveals plugins that previously succeeded. If you skip capturing it now, the only surviving evidence of a refused plugin after the upgrade is that single ERROR line in the log.

## Troubleshooting: Error Summary

**Q1: After pg_upgrade, do I have to resynchronize the initial data copy?**

According to the official 17 documentation, no. The Release 17 page states that pg_upgrade preserves logical replication slots on publishers and full subscription state on subscribers, allowing upgrades to future major versions to continue logical replication without requiring copy to resynchronize. The precondition is that the slots and subscription state were already complete before the upgrade.

**Q2: Can pg_combinebackup take only the incremental backup?**

No. An incremental backup cannot be used directly and must be combined with the backups it depends on, and the final argument must be the full backup, otherwise you trigger cannot generate a manifest because no manifest is available for the final input backup.

**Q3: Does sslnegotiation=direct work against a 16 server?**

No. The docs state it requires ALPN and only works on PostgreSQL 17 and later servers.

**Q4: The subscriber is idle with no error at all. What do I check first?**

Check whether the physical slots listed in synchronized_standby_slots exist or have been invalidated, because the docs state logical replication will not proceed in that case. Then confirm the matching standby has sync_replication_slots = true, and look at the active field in pg_stat_subscription and pg_replication_slots.

**Q5: My subscriber complains that sequence values do not match?**

This is a documented limitation: sequence data is not replicated. Values in serial or identity columns arrive as table data, but the sequence on the subscriber stays at its start value. Read-only subscribers are usually unaffected, while subscribers that take writes need the sequences corrected manually.

All error strings, parameter defaults and limitations above come from the PostgreSQL official documentation and source code, verified as of October 11, 2026:

- Release 17 change list: https://www.postgresql.org/docs/17/release-17.html
- Replication settings (synchronized_standby_slots, max_slot_wal_keep_size, output_plugin_libraries): https://www.postgresql.org/docs/17/runtime-config-replication.html
- pg_basebackup including --incremental: https://www.postgresql.org/docs/17/app-pgbasebackup.html
- pg_combinebackup: https://www.postgresql.org/docs/17/app-pgcombinebackup.html
- Logical replication restrictions: https://www.postgresql.org/docs/17/logical-replication-restrictions.html
- CREATE SUBSCRIPTION parameters: https://www.postgresql.org/docs/17/sql-createsubscription.html
- Versions and EOL dates: https://www.postgresql.org/versions.json

To be explicit about sourcing: this piece contains **no affiliate links**. Every error string was taken from the errmsg and pg_fatal literals inside PostgreSQL function bodies rather than from search result summaries. requested WAL segment %s has already been removed comes from CheckXLogRemoved() in xlog.c, and server does not support incremental backup comes from the explicit MINIMUM_VERSION_FOR_WAL_SUMMARIES version check in pg_basebackup.c.

If you are running this in a self-hosted lab, the hardware tradeoffs are covered in [PostgreSQL 17 Troubleshooting in Production](https://yaohehe.github.io/2026-10-06-postgresql-17-troubleshooting-in-production-5-real-en.html), which covers the wait-event class of problem where the database is up, CPU sits at 10%, slow query logs are clean, and every endpoint times out. That is a different layer from the upgrade and replication material here. For the orchestration side, see [Docker Compose 5.x Changes Not Applying](https://yaohehe.github.io/2026-10-06-docker-compose-changes-not-applying-4-real-fixes-en.html).
