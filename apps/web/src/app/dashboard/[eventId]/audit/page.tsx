"use client";

import { auditEntrySchema, eventRoleSchema, type AuditEntry } from "@tan-party/contracts";
import { Download } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { z } from "zod";
import { useEvent } from "@/components/admin/EventContext";
import { PageHead } from "@/components/admin/PageHead";
import { Button } from "@/components/ui/Button";
import { QueryGate } from "@/components/ui/Feedback";
import { Select } from "@/components/ui/Field";
import { Cell, EmptyState, Pager, Row, SearchInput, Table, usePages } from "@/components/ui/Table";
import { Tag } from "@/components/ui/Tag";
import { useApi } from "@/lib/api";
import { download, toCsv } from "@/lib/export";
import { fill, useI18n } from "@/lib/i18n";

const auditListSchema = z.array(auditEntrySchema);
const ACTION_TYPES = auditEntrySchema.shape.action.options;

export default function AuditPage() {
  const { t, loc, locale } = useI18n();
  const { event, path } = useEvent();
  const audit = useApi(`${path}/audit`, auditListSchema);
  const [query, setQuery] = useState("");
  const [action, setAction] = useState("");
  const needle = useDeferredValue(query).trim().toLowerCase();
  const formatter = new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "medium" });

  const describe = (entry: AuditEntry) => {
    const parsedRole = eventRoleSchema.safeParse(entry.detail.role);
    return fill(t.draw[`audit${entry.action}`], {
      prize: entry.detail.prizeName ? loc(entry.detail.prizeName) : "",
      names: entry.detail.names?.join(", ") ?? "",
      reason: entry.detail.reason ? t.draw[entry.detail.reason] : "",
      role: parsedRole.success ? t.roles[parsedRole.data] : (entry.detail.role ?? ""),
      count: entry.detail.count ?? 0
    });
  };

  const all = audit.data ?? [];
  const filtered = all.filter((entry) => {
    if (action && entry.action !== action) return false;
    if (!needle) return true;
    const text = describe(entry).toLowerCase();
    return entry.actor.toLowerCase().includes(needle) || text.includes(needle) || entry.action.toLowerCase().includes(needle);
  });
  const { rows, pager } = usePages(filtered);

  const exportCsv = () => {
    download(
      `audit-${event.code}.csv`,
      toCsv([
        [t.audit.time, t.audit.action, t.audit.actor, t.audit.detail],
        ...filtered.map((entry) => [
          new Date(entry.createdAt).toISOString(),
          t.audit[`type_${entry.action}`],
          entry.actor,
          describe(entry)
        ])
      ])
    );
  };

  return (
    <>
      <PageHead title={t.admin.audit} hint={t.audit.hint}>
        <Button disabled={filtered.length === 0} onClick={exportCsv}>
          <Download size={18} aria-hidden />
          {t.summary.csv}
        </Button>
      </PageHead>
      {!audit.data ? (
        <QueryGate error={audit.error} onRetry={() => void audit.refetch()} />
      ) : all.length === 0 ? (
        <EmptyState title={t.audit.empty} />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <SearchInput label={t.audit.search} value={query} onChange={setQuery} />
            <div className="w-full sm:w-56">
              <Select
                label={t.audit.action}
                hideLabel
                value={action}
                onChange={(change) => setAction(change.target.value)}
                options={[
                  { value: "", label: t.audit.allActions },
                  ...ACTION_TYPES.map((value) => ({ value, label: t.audit[`type_${value}`] }))
                ]}
              />
            </div>
          </div>
          {rows.length === 0 ? (
            <EmptyState title={t.admin.noMatch}>
              <Button
                onClick={() => {
                  setQuery("");
                  setAction("");
                }}
              >
                {t.admin.clearFilter}
              </Button>
            </EmptyState>
          ) : (
            <Table head={[t.audit.time, t.audit.action, t.audit.actor, t.audit.detail]}>
              {rows.map((entry) => (
                <Row key={entry.id}>
                  <Cell className="font-mono text-xs whitespace-nowrap text-ink-muted">
                    <time dateTime={entry.createdAt}>{formatter.format(new Date(entry.createdAt))}</time>
                  </Cell>
                  <Cell>
                    <Tag>{t.audit[`type_${entry.action}`]}</Tag>
                  </Cell>
                  <Cell className="font-semibold">{entry.actor}</Cell>
                  <Cell wide className="break-words text-ink-muted">
                    {describe(entry)}
                  </Cell>
                </Row>
              ))}
            </Table>
          )}
          <Pager {...pager} />
        </>
      )}
    </>
  );
}
