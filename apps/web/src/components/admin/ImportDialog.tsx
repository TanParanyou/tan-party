"use client";

import { importResultSchema, MAX_IMPORT_ROWS } from "@tan-party/contracts";
import { Download, FileUp } from "lucide-react";
import { useMemo, useState } from "react";
import { Button, buttonClass } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { ErrorText } from "@/components/ui/Feedback";
import { toast } from "@/components/ui/Toast";
import { api, useAction } from "@/lib/api";
import { download, toCsv } from "@/lib/export";
import { decodeCsv, parseGuests } from "@/lib/guest-csv";
import { fill, useI18n } from "@/lib/i18n";
import { readXlsx } from "@/lib/xlsx";

export function ImportDialog({ path, onClose }: { path: string; onClose: () => void }) {
  const { t, locale } = useI18n();
  const [text, setText] = useState("");
  const [unreadable, setUnreadable] = useState(false);
  const { rows, skipped } = useMemo(() => parseGuests(text), [text]);
  const tooMany = rows.length > MAX_IMPORT_ROWS;
  const importGuests = useAction(async () => {
    const result = importResultSchema.parse(await api("POST", `${path}/guests/import`, { rows }));
    toast(fill(t.event.imported, { total: result.total }));
    onClose();
  }, [path, `${path}/guests`]);

  return (
    <Dialog
      title={t.event.import}
      onClose={onClose}
      footer={
        <Button
          variant="primary"
          disabled={rows.length === 0 || tooMany}
          isLoading={importGuests.isPending}
          onClick={() => importGuests.mutate(undefined)}
        >
          {t.event.import}
        </Button>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        <p className="text-ink-muted">{t.event.importHint}</p>
        <div className="flex flex-wrap items-center gap-2">
          <label
            className={buttonClass("outline", "relative cursor-pointer focus-within:outline-2 focus-within:outline-offset-2")}
          >
            <FileUp size={18} aria-hidden />
            {t.event.chooseFile}
            <input
              type="file"
              accept=".xlsx,.csv,text/csv,text/plain"
              className="absolute inset-0 cursor-pointer opacity-0"
              onChange={async (change) => {
                const file = change.target.files?.[0];
                change.target.value = "";
                if (!file) return;
                setUnreadable(false);
                try {
                  const buffer = await file.arrayBuffer();
                  setText(/\.xlsx$/i.test(file.name) ? await readXlsx(buffer) : decodeCsv(buffer));
                } catch {
                  setUnreadable(true);
                }
              }}
            />
          </label>
          <Button
            onClick={() =>
              download(
                "guests-template.csv",
                toCsv(
                  locale === "en"
                    ? [
                        ["Name", "Code", "Department", "Table"],
                        ["Alex Chen", "EMP001", "Engineering", "A1"],
                        ["Suda Lee", "EMP002", "Marketing", "B2"]
                      ]
                    : [
                        ["ชื่อ", "รหัส", "แผนก", "โต๊ะ"],
                        ["สมชาย ใจดี", "EMP001", "Engineering", "A1"],
                        ["สุดา รักงาน", "EMP002", "Marketing", "B2"]
                      ]
                )
              )
            }
          >
            <Download size={18} aria-hidden />
            {t.admin.csvTemplate}
          </Button>
        </div>
        {unreadable ? (
          <p role="alert" className="font-semibold text-bad">
            {t.event.unreadable}
          </p>
        ) : null}
        <label className="flex flex-col gap-1.5 font-semibold">
          {t.event.pasteLabel}
          <textarea
            value={text}
            onChange={(change) => setText(change.target.value)}
            rows={8}
            className="w-full rounded-card border border-line-strong bg-paper p-4 font-mono text-base font-normal"
          />
        </label>
        {rows.length > 0 ? (
          <p role="status" className={tooMany ? "font-semibold text-bad" : "font-semibold"}>
            {tooMany ? fill(t.event.tooMany, { max: MAX_IMPORT_ROWS }) : fill(t.event.preview, { n: rows.length })}
          </p>
        ) : null}
        {skipped.length > 0 ? <p>{fill(t.event.skipped, { lines: skipped.slice(0, 10).join(", ") })}</p> : null}
        <ErrorText error={importGuests.error} />
      </div>
    </Dialog>
  );
}
