"use client";

import { can, eventSummarySchema } from "@tan-party/contracts";
import {
  Activity,
  ChartNoAxesColumn,
  ChevronsUpDown,
  Clapperboard,
  Copy,
  Ellipsis,
  FlaskConical,
  History,
  Languages,
  LayoutDashboard,
  LogOut,
  MonitorPlay,
  KeyRound,
  Settings,
  Shirt,
  SlidersHorizontal,
  UserCheck,
  Users,
  X
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { z } from "zod";
import { useEntries } from "@/components/contest/Entries";
import { buttonClass } from "@/components/ui/Button";
import { ErrorText } from "@/components/ui/Feedback";
import { Menu, menuItemClass } from "@/components/ui/Menu";
import { Tag } from "@/components/ui/Tag";
import { useApi } from "@/lib/api";
import { formatDay } from "@/lib/event-status";
import { fill, useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { ColorModeButton } from "./ColorModeButton";
import { useEvent, useStageStatus } from "./EventContext";
import { useClone } from "./useClone";
import { useSignOut } from "./useSignOut";

const PREP_PAGES = [
  { slug: "overview", Icon: LayoutDashboard },
  { slug: "guests", Icon: Users },
  { slug: "program", Icon: Clapperboard },
  { slug: "contest", Icon: Shirt },
  { slug: "staff", Icon: KeyRound },
  { slug: "settings", Icon: Settings }
] as const;
const LIVE_PAGES = [
  { slug: "monitor", Icon: Activity }
] as const;
const POST_PAGES = [
  { slug: "summary", Icon: ChartNoAxesColumn },
  { slug: "audit", Icon: History }
] as const;
const PAGES = [...PREP_PAGES, ...LIVE_PAGES, ...POST_PAGES] as const;
const ON_PHONE = ["overview", "monitor", "guests", "program"] as const;
const DRAWER = "event-drawer";
const eventsSchema = z.array(eventSummarySchema);

function useNav() {
  const { event } = useEvent();
  const pathname = usePathname();
  const base = `/dashboard/${event.id}`;
  return PAGES.map((page) => {
    const href = page.slug === "overview" ? base : `${base}/${page.slug}`;
    return { ...page, href, isCurrent: pathname === href };
  });
}

/** Everything around the pages of one event: menu, top bar, status bar, and tabs on a phone. */
export function EventShell({ children }: { children: ReactNode }) {
  const { t, loc } = useI18n();
  const { event, path } = useEvent();
  const nav = useNav();
  const clone = useClone(path);
  const current = nav.find(({ isCurrent }) => isCurrent);
  const [drawerOpen, setDrawerOpen] = useState(false);
  return (
    <div className="grid min-h-dvh lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh border-r border-line bg-wash lg:block">
        <Rail />
      </aside>
      <div
        id={DRAWER}
        popover="auto"
        role="dialog"
        aria-label={t.admin.menu}
        onToggle={(event) => setDrawerOpen(event.newState === "open")}
        // Following a link closes it; opening the event list inside does not
        onClick={(click) => {
          if (click.target instanceof Element && click.target.closest("a")) click.currentTarget.hidePopover();
        }}
        className="fixed inset-y-0 right-auto left-0 m-0 h-dvh max-h-none w-[min(18rem,86vw)] border-r border-line bg-wash p-0 text-carbon backdrop:bg-scrim-soft lg:hidden"
      >
        {drawerOpen ? (
          <Rail onClose={() => (document.getElementById(DRAWER) as HTMLElement | null)?.hidePopover?.()} />
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-10 flex min-h-15 items-center gap-2 border-b border-line bg-paper px-4 py-2 lg:px-8">
          <nav aria-label={t.admin.allEvents} className="mr-auto flex min-w-0 items-center gap-2">
            <Link href="/dashboard" className="hidden text-ink-muted underline-offset-4 hover:text-carbon hover:underline lg:inline">
              {t.admin.allEvents}
            </Link>
            <span aria-hidden className="hidden text-ink-muted lg:inline">
              /
            </span>
            <span className="truncate font-semibold max-lg:text-base">
              <span className="lg:hidden">{loc(event.name)}</span>
              <span className="hidden lg:inline">{current ? t.admin[current.slug] : null}</span>
            </span>
          </nav>
          <Menu
            label={t.admin.moreActions}
            align="end"
            className={buttonClass("quiet", "px-0")}
            trigger={<Ellipsis size={18} aria-hidden />}
          >
            <Link href={`/desk/${event.id}`} className={menuItemClass()}>
              <UserCheck size={18} aria-hidden />
              {t.event.openDesk}
            </Link>
            {can(event.myRole, "event:clone") && !event.isRehearsal ? (
              <button type="button" className={menuItemClass()} disabled={clone.isPending} onClick={() => clone.mutate(true)}>
                <FlaskConical size={18} aria-hidden />
                {t.copy.rehearse}
              </button>
            ) : null}
            {can(event.myRole, "event:clone") ? (
              <button type="button" className={menuItemClass()} disabled={clone.isPending} onClick={() => clone.mutate(false)}>
                <Copy size={18} aria-hidden />
                {t.copy.clone}
              </button>
            ) : null}
          </Menu>
          <Link href={`/stage/${event.id}`} target="_blank" aria-label={t.event.openStage} className={buttonClass("outline", "max-sm:px-0")}>
            <MonitorPlay size={18} aria-hidden />
            <span className="max-sm:hidden">{t.event.openStage}</span>
          </Link>
          <Link href={`/mc/${event.id}`} aria-label={t.admin.console} className={buttonClass("primary", "max-sm:px-0")}>
            <SlidersHorizontal size={18} aria-hidden />
            <span className="max-sm:hidden">{t.admin.console}</span>
          </Link>
        </header>
        <main className="flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6 lg:px-8">
          <ErrorText error={clone.error} />
          {children}
        </main>
        <StatusBar />
        <nav
          aria-label={t.admin.mainMenu}
          className="sticky bottom-0 z-10 grid grid-cols-5 border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] lg:hidden"
        >
          {ON_PHONE.map((slug) => {
            const item = nav.find((page) => page.slug === slug);
            if (!item) return null;
            const { href, Icon, isCurrent } = item;
            const label =
              slug === "monitor"
                ? t.admin.monitorShort
                : slug === "program"
                  ? t.admin.programShort
                  : t.admin[slug];
            return (
              <Link key={slug} href={href} aria-current={isCurrent ? "page" : undefined} className={tabClass(isCurrent)}>
                <Icon size={20} strokeWidth={isCurrent ? 2.6 : 2} aria-hidden />
                <span className="max-w-full truncate">{label}</span>
              </Link>
            );
          })}
          <button type="button" popoverTarget={DRAWER} className={tabClass(!ON_PHONE.some((slug) => slug === current?.slug))}>
            <Ellipsis size={20} aria-hidden />
            {t.admin.more}
          </button>
        </nav>
      </div>
    </div>
  );
}

const tabClass = (isCurrent: boolean) =>
  cn(
    "flex min-h-15 min-w-0 flex-col items-center justify-center gap-0.5 px-1 text-xs font-medium text-ink-muted",
    isCurrent && "font-bold text-carbon"
  );

function Rail({ onClose }: { onClose?: () => void }) {
  const { t, toggleLocale } = useI18n();
  const { event } = useEvent();
  const nav = useNav();
  const signOut = useSignOut();
  const waiting = useEntries(event.id).data?.filter(({ status }) => status === "PENDING").length ?? 0;
  return (
    <div className="flex h-full flex-col gap-3.5 overflow-y-auto px-3 py-3.5">
      <div className="flex items-center justify-between gap-2">
        <Link href="/dashboard" className="px-2 py-1.5 font-display text-xl leading-none">
          {t.common.appName}
        </Link>
        {onClose ? (
          <button
            type="button"
            aria-label={t.common.close}
            onClick={onClose}
            className={buttonClass("quiet", "px-0")}
          >
            <X size={18} aria-hidden />
          </button>
        ) : null}
      </div>
      <EventSwitcher />
      <nav aria-label={t.admin.menu} className="flex flex-col gap-3">
        <div>
          <p className="px-3.5 pb-1 text-xs font-medium text-ink-muted">{t.admin.groupPrep}</p>
          <ul className="flex flex-col gap-0.5">
            {PREP_PAGES.map(({ slug }) => {
              const item = nav.find((page) => page.slug === slug);
              if (!item) return null;
              const { href, Icon, isCurrent } = item;
              return (
                <li key={slug}>
                  <Link
                    href={href}
                    aria-current={isCurrent ? "page" : undefined}
                    className={cn(
                      "flex min-h-(--ctl) items-center gap-2.5 rounded-full px-3.5 font-medium",
                      isCurrent ? "bg-carbon text-paper" : "text-ink-muted hover:bg-mist hover:text-carbon"
                    )}
                  >
                    <Icon size={18} aria-hidden />
                    {t.admin[slug]}
                    {slug === "contest" && waiting > 0 ? (
                      <Tag tone="warn" className="ml-auto">
                        {waiting}
                        <span className="sr-only">{t.admin.pending}</span>
                      </Tag>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
        <div>
          <p className="px-3.5 pb-1 text-xs font-medium text-ink-muted">{t.admin.groupLive}</p>
          <ul className="flex flex-col gap-0.5">
            {LIVE_PAGES.map(({ slug }) => {
              const item = nav.find((page) => page.slug === slug);
              if (!item) return null;
              const { href, Icon, isCurrent } = item;
              return (
                <li key={slug}>
                  <Link
                    href={href}
                    aria-current={isCurrent ? "page" : undefined}
                    className={cn(
                      "flex min-h-(--ctl) items-center gap-2.5 rounded-full px-3.5 font-medium",
                      isCurrent ? "bg-carbon text-paper" : "text-ink-muted hover:bg-mist hover:text-carbon"
                    )}
                  >
                    <Icon size={18} aria-hidden />
                    {t.admin[slug]}
                  </Link>
                </li>
              );
            })}
            <li>
              <Link
                href={`/mc/${event.id}`}
                className="flex min-h-(--ctl) items-center gap-2.5 rounded-full px-3.5 font-medium text-ink-muted hover:bg-mist hover:text-carbon"
              >
                <SlidersHorizontal size={18} aria-hidden />
                {t.admin.console}
              </Link>
            </li>
            <li>
              <Link
                href={`/desk/${event.id}`}
                className="flex min-h-(--ctl) items-center gap-2.5 rounded-full px-3.5 font-medium text-ink-muted hover:bg-mist hover:text-carbon"
              >
                <UserCheck size={18} aria-hidden />
                {t.admin.desk}
              </Link>
            </li>
            <li>
              <Link
                href={`/stage/${event.id}`}
                target="_blank"
                className="flex min-h-(--ctl) items-center gap-2.5 rounded-full px-3.5 font-medium text-ink-muted hover:bg-mist hover:text-carbon"
              >
                <MonitorPlay size={18} aria-hidden />
                {t.event.openStage}
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <p className="px-3.5 pb-1 text-xs font-medium text-ink-muted">{t.admin.groupPost}</p>
          <ul className="flex flex-col gap-0.5">
            {POST_PAGES.map(({ slug }) => {
              const item = nav.find((page) => page.slug === slug);
              if (!item) return null;
              const { href, Icon, isCurrent } = item;
              return (
                <li key={slug}>
                  <Link
                    href={href}
                    aria-current={isCurrent ? "page" : undefined}
                    className={cn(
                      "flex min-h-(--ctl) items-center gap-2.5 rounded-full px-3.5 font-medium",
                      isCurrent ? "bg-carbon text-paper" : "text-ink-muted hover:bg-mist hover:text-carbon"
                    )}
                  >
                    <Icon size={18} aria-hidden />
                    {t.admin[slug]}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </nav>
      <div className="mt-auto flex flex-col border-t border-line pt-2.5">
        <ColorModeButton showLabel className="justify-start gap-2.5 px-3.5 font-medium" />
        <button type="button" className={menuItemClass()} onClick={toggleLocale}>
          <Languages size={18} aria-hidden />
          {t.common.switchLocale}
        </button>
        <button type="button" className={menuItemClass()} disabled={signOut.isPending} onClick={() => signOut.mutate(undefined)}>
          <LogOut size={18} aria-hidden />
          {t.login.signOut}
        </button>
        <ErrorText error={signOut.error} />
      </div>
    </div>
  );
}

function EventSwitcher() {
  const { t, loc, locale } = useI18n();
  const { event } = useEvent();
  const events = useApi("/v1/events", eventsSchema);
  return (
    <Menu
      className="flex w-full items-center gap-2 rounded-full border border-line-strong bg-paper px-4 py-1.5 text-left hover:bg-mist"
      trigger={
        <>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{loc(event.name)}</span>
            <span className="block font-mono text-xs text-ink-muted">{event.code}</span>
          </span>
          <ChevronsUpDown size={16} aria-hidden className="shrink-0" />
        </>
      }
    >
      {(events.data ?? []).map((one) => (
        <Link
          key={one.id}
          href={`/dashboard/${one.id}`}
          aria-current={one.id === event.id ? "true" : undefined}
          className={menuItemClass("max-w-72 flex-col items-start gap-0.5 py-2 aria-[current]:bg-mist")}
        >
          <span className="flex w-full items-center gap-2">
            <span className="min-w-0 flex-1 truncate">{loc(one.name)}</span>
            {one.isRehearsal ? <Tag tone="warn">{t.admin.rehearsal}</Tag> : null}
          </span>
          {one.eventDate ? (
            <span className="text-xs font-normal text-ink-muted">{formatDay(one.eventDate, locale)}</span>
          ) : null}
        </Link>
      ))}
      <Link href="/dashboard" className={menuItemClass("text-ink-muted")}>
        {t.admin.allEvents}
      </Link>
    </Menu>
  );
}

function StatusBar() {
  const { t } = useI18n();
  const { event, room } = useEvent();
  const stage = useStageStatus();
  return (
    <footer className="sticky bottom-0 z-10 hidden min-h-8 items-center gap-4 border-t border-line bg-wash px-8 font-mono text-xs font-medium lg:flex">
      <span className="font-semibold">{event.code}</span>
      {room.stats ? (
        <>
          <span>{fill(t.admin.phones, { n: room.stats.online })}</span>
          <span>{fill(t.mc.checkedIn, { n: room.stats.checkedIn, total: room.stats.total })}</span>
        </>
      ) : null}
      <span className="ml-auto flex items-center gap-2">
        <Dot tone={room.status === "live" && stage === "on" ? "on" : stage === "lost" || room.status === "offline" ? "bad" : "off"} />
        {room.status === "live"
          ? { on: t.admin.stageOn, lost: t.admin.stageLost, off: t.admin.stageOff }[stage]
          : t.room[room.status === "denied" ? "offline" : room.status]}
      </span>
      <Clock />
    </footer>
  );
}

export function Dot({ tone }: { tone: "on" | "bad" | "off" }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block size-2 shrink-0 rounded-full", { on: "bg-live", bad: "bg-bad", off: "bg-gray" }[tone])}
    />
  );
}

function Clock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);
  return <time>{now?.toLocaleTimeString("en-GB")}</time>;
}
