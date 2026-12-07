import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Flame,
  LayoutGrid,
  List as ListIcon,
  Lock,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Target,
} from "lucide-react";
import { EmptyState, Sensitive, ToneChip } from "@/components/brand";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  isRevisitOutcomeColumn,
  monthName,
  monthOf,
  shiftMonth,
  useBoardDef,
  useCurrentUser,
  useCustomerPipelineAccess,
  usePerson,
  usePipelineAccess,
  usePipelineBoard,
  useStageNames,
  useTeamSettings,
  useUnlocks,
  useUplinePrivacyMap,
  type BoardCard,
  type BoardColumn,
  type BoardKind,
  type CustomerBand,
  type PeriodDays,
  type PipelineColumn,
  type PipelineScope,
  type RecruitingBand,
} from "@/data";
import { localDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useCustomerMove } from "../customers/useCustomerMove";
import { BoardView } from "./Board";
import { CardSheet } from "./CardSheet";
import { ContactPickerDialog, type ExistingCardInfo } from "./ContactPickerDialog";
import { CustomizeStepsDialog } from "./CustomizeStepsDialog";
import { GoalHeader } from "./GoalHeader";
import { HotspotsDialog } from "./HotspotsDialog";
import { useBoardStepConversions } from "./stepConversions";
import { ListView } from "./ListView";
import { StatRequestsPanel } from "./StatsSharing";
import {
  TakeOffBoardDialog,
  type OutcomeColumn,
  type TakeOffBoardTarget,
} from "./TakeOffBoardDialog";
import { TeamGoalsDialog } from "./TeamGoalsDialog";
import { useMoveCard } from "./useMoveCard";

export type PipelineTab = "board" | "conversions";

export interface PipelineSearchPatch {
  board?: BoardKind;
  scope?: "team" | "mine";
  view?: "board" | "list";
  person?: string;
}

export interface PipelinePageProps {
  board?: BoardKind;
  scope?: "team" | "mine";
  view?: "board" | "list";
  personId?: string;
  initialHotspotsOpen?: boolean;
  onUpdateSearch: (patch: PipelineSearchPatch) => void;
}

export function PipelinePage({
  board: boardProp,
  scope: scopeProp,
  view: viewProp,
  personId,
  initialHotspotsOpen = false,
  onUpdateSearch,
}: PipelinePageProps) {
  const me = useCurrentUser();
  const unlocks = useUnlocks();
  const recruitingAccess = usePipelineAccess();
  const customerAccess = useCustomerPipelineAccess();
  const privacy = useUplinePrivacyMap();

  const [month, setMonth] = useState(() => monthOf(localDate()));
  const [periodDays, setPeriodDays] = useState<PeriodDays>(90);
  const [hotspotsOpen, setHotspotsOpen] = useState(initialHotspotsOpen);
  const [focusStepKey, setFocusStepKey] = useState<string | null>(null);
  const [stepsDialogOpen, setStepsDialogOpen] = useState(false);
  const [targetsDialogOpen, setTargetsDialogOpen] = useState(false);
  const [pickerTarget, setPickerTarget] = useState<{
    id: string;
    label: string;
  } | null>(null);
  const [openPersonId, setOpenPersonId] = useState<string | null>(null);
  const [takeOffTarget, setTakeOffTarget] = useState<{
    target: TakeOffBoardTarget;
    initialOutcome?: OutcomeColumn;
  } | null>(null);

  // Strip legacy `?tab=conversions` from URL gracefully while keeping Hotspots open.
  useEffect(() => {
    if (!initialHotspotsOpen) return;
    onUpdateSearch({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const recruitingUnlocked = unlocks.can.team;
  const activeBoard: BoardKind = boardProp ?? (recruitingUnlocked ? "recruiting" : "customer");
  const activeView: "board" | "list" = viewProp === "list" ? "list" : "board";

  const isDownline = !!personId && personId !== me.personId;
  const inspectedPerson = usePerson(isDownline && personId ? personId : "");
  const activeScope: PipelineScope =
    isDownline && personId
      ? scopeProp === "mine"
        ? `person:${personId}:mine`
        : `person:${personId}`
      : scopeProp === "mine"
        ? "mine"
        : "team";

  const privRow = isDownline && personId ? privacy.get(personId) : undefined;
  const privAccess = privRow
    ? activeBoard === "customer"
      ? privRow.contactsAccess
      : privRow.recruitingAccess
    : "edit";
  const isPrivateDownline = isDownline && privAccess === "private";
  const isReadOnlyDownline = isDownline && privAccess !== "edit";

  const isRecruitingLockedView = activeBoard === "recruiting" && !recruitingUnlocked;

  const boardData = usePipelineBoard(activeBoard, activeScope, month);
  const stages = useStageNames(activeBoard);
  const rawDef = useBoardDef(activeBoard);
  const def = stages.board(rawDef);

  const recruitingCols = useMemo(
    () =>
      activeBoard === "recruiting" && boardData
        ? (boardData.columns as PipelineColumn<RecruitingBand>[])
        : [],
    [activeBoard, boardData],
  );
  const customerCols = useMemo(
    () =>
      activeBoard === "customer" && boardData
        ? (boardData.columns as PipelineColumn<CustomerBand>[])
        : [],
    [activeBoard, boardData],
  );

  const recruitingMover = useMoveCard(recruitingCols);
  const customerMover = useCustomerMove(customerCols);
  const teamSettings = useTeamSettings(activeScope);
  const { steps: stepConversions, columnConversions } = useBoardStepConversions(
    activeBoard,
    activeScope,
    periodDays,
    boardData?.columns ?? [],
  );

  // Build map from personId -> current card/column on active board (excluding virtual `revisit` duplicate).
  const cardsByPerson = useMemo(() => {
    const map = new Map<string, { card: BoardCard; columnLabel: string; info: ExistingCardInfo }>();
    if (!boardData) return map;
    for (const col of boardData.columns) {
      if (col.id === "revisit") continue;
      for (const band of boardData.bands) {
        const bCol = band.columns.find((c) => c.column.id === col.id);
        if (!bCol) continue;
        for (const card of bCol.cards) {
          map.set(card.personId, {
            card,
            columnLabel: col.label,
            info: {
              personId: card.personId,
              column: col.id,
              columnLabel: col.label,
            },
          });
        }
      }
    }
    // Also map cards surfaced in `revisit` in case not already keyed
    for (const band of boardData.bands) {
      for (const bCol of band.columns) {
        for (const card of bCol.cards) {
          if (!map.has(card.personId)) {
            map.set(card.personId, {
              card,
              columnLabel: bCol.column.label,
              info: {
                personId: card.personId,
                column: card.column,
                columnLabel: bCol.column.label,
              },
            });
          }
        }
      }
    }
    return map;
  }, [boardData]);

  const pickerExistingMap = useMemo(() => {
    const m = new Map<string, ExistingCardInfo>();
    for (const [pid, v] of cardsByPerson.entries()) {
      m.set(pid, v.info);
    }
    return m;
  }, [cardsByPerson]);

  const flatBoardColumns = useMemo<BoardColumn<string>[]>(() => {
    if (!boardData) return [];
    const out: BoardColumn<string>[] = [];
    for (const band of boardData.bands) {
      for (const col of band.columns) out.push(col);
    }
    return out;
  }, [boardData]);

  if (!customerAccess.enabled && !recruitingAccess.enabled) {
    return <NoPipeline />;
  }

  const handleMove = (id: string, name: string, toColumn: string) => {
    if (isReadOnlyDownline) return;
    if (isRevisitOutcomeColumn(toColumn)) {
      const hit = cardsByPerson.get(id);
      setTakeOffTarget({
        target: {
          board: activeBoard,
          personId: id,
          name,
          currentColumn: hit?.card.column ?? "contact",
          revisitAt: hit?.card.revisitAt ?? null,
          revisitNote: hit?.card.revisitNote ?? null,
        },
        initialOutcome: toColumn as OutcomeColumn,
      });
      return;
    }
    if (activeBoard === "customer") {
      customerMover.move(id, name, toColumn);
    } else {
      recruitingMover.move(id, name, toColumn);
    }
  };

  const activeSheetEntry = openPersonId ? (cardsByPerson.get(openPersonId) ?? null) : null;

  const isThisMonth = monthOf(localDate()) === month;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[1440px] flex-col gap-4 px-4 py-4 lg:px-6">
      {/* Ultra-clean unified pipeline header (F9) */}
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Board Switcher */}
          <div
            role="group"
            aria-label="Pipeline type"
            className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-line bg-surface p-1 shadow-xs"
          >
            <Button
              type="button"
              size="sm"
              variant={activeBoard === "customer" ? "default" : "ghost"}
              aria-pressed={activeBoard === "customer"}
              onClick={() => {
                setOpenPersonId(null);
                onUpdateSearch({ board: "customer" });
              }}
              className="h-8 rounded-lg px-3 text-xs font-semibold sm:text-sm"
            >
              Customer Pipeline
            </Button>
            <Button
              type="button"
              size="sm"
              variant={activeBoard === "recruiting" ? "default" : "ghost"}
              aria-pressed={activeBoard === "recruiting"}
              disabled={!recruitingUnlocked}
              title={
                recruitingUnlocked
                  ? "Recruiting Pipeline"
                  : "Unlocks when you sponsor your first team member"
              }
              onClick={() => {
                if (!recruitingUnlocked) return;
                setOpenPersonId(null);
                onUpdateSearch({ board: "recruiting" });
              }}
              className="h-8 gap-1.5 rounded-lg px-3 text-xs font-semibold sm:text-sm"
            >
              {!recruitingUnlocked ? <Lock className="h-3.5 w-3.5" aria-hidden="true" /> : null}
              <span>Recruiting Pipeline</span>
            </Button>
          </div>

          {/* Right Controls: Scope + Board/List + Hotspots + Settings */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Scope switcher */}
            <div
              role="group"
              aria-label="Scope"
              className="inline-flex items-center gap-1 rounded-xl border border-line bg-surface p-1 shadow-xs"
            >
              <Button
                type="button"
                size="sm"
                variant={scopeProp !== "mine" ? "secondary" : "ghost"}
                aria-pressed={scopeProp !== "mine"}
                onClick={() => onUpdateSearch({ scope: "team" })}
                className="h-7 rounded-lg px-2.5 text-xs"
              >
                Whole team
              </Button>
              <Button
                type="button"
                size="sm"
                variant={scopeProp === "mine" ? "secondary" : "ghost"}
                aria-pressed={scopeProp === "mine"}
                onClick={() => onUpdateSearch({ scope: "mine" })}
                className="h-7 rounded-lg px-2.5 text-xs"
              >
                {isDownline ? "Personal" : "Just you"}
              </Button>
            </div>

            {/* View toggle: Board | List */}
            <div
              role="group"
              aria-label="View"
              className="inline-flex items-center gap-1 rounded-xl border border-line bg-surface p-1 shadow-xs"
            >
              <Button
                type="button"
                size="sm"
                variant={activeView === "board" ? "secondary" : "ghost"}
                aria-pressed={activeView === "board"}
                onClick={() => onUpdateSearch({ view: "board" })}
                className="h-7 gap-1 rounded-lg px-2.5 text-xs"
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                Board
              </Button>
              <Button
                type="button"
                size="sm"
                variant={activeView === "list" ? "secondary" : "ghost"}
                aria-pressed={activeView === "list"}
                onClick={() => onUpdateSearch({ view: "list" })}
                className="h-7 gap-1 rounded-lg px-2.5 text-xs"
              >
                <ListIcon className="h-3.5 w-3.5" aria-hidden="true" />
                List
              </Button>
            </div>

            {/* Interactive Hotspots button */}
            {!isRecruitingLockedView && !isPrivateDownline ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setFocusStepKey(null);
                  setHotspotsOpen(true);
                }}
                className="h-8 gap-1.5 text-xs"
              >
                <Flame className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                Hotspots
              </Button>
            ) : null}

            {/* Customize steps quick button */}
            {!isRecruitingLockedView && !isDownline ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setStepsDialogOpen(true)}
                title="Customize steps"
                className="h-8 gap-1.5 text-xs"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                Steps
              </Button>
            ) : null}

            {/* Board Settings */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  aria-label="Board settings"
                  title="Board settings"
                  className="h-8 w-8"
                >
                  <Settings className="h-4 w-4" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="text-xs">Board settings</DropdownMenuLabel>
                {!isRecruitingLockedView ? (
                  <DropdownMenuItem onSelect={() => setStepsDialogOpen(true)}>
                    Customize steps
                  </DropdownMenuItem>
                ) : null}
                {activeBoard === "recruiting" && teamSettings ? (
                  <DropdownMenuItem onSelect={() => setTargetsDialogOpen(true)}>
                    <Target className="mr-1.5 h-3.5 w-3.5" />
                    Conversion targets
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuSeparator />
                <div className="flex items-center justify-between px-2 py-1.5 text-xs">
                  <span className="text-muted-foreground">Month</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setMonth((m) => shiftMonth(m, -1))}
                      aria-label="Previous month"
                      className="rounded p-1 hover:bg-surface-2"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-[68px] text-center font-medium">
                      {monthName(month, "short")}
                    </span>
                    <button
                      type="button"
                      disabled={isThisMonth}
                      onClick={() => setMonth((m) => shiftMonth(m, 1))}
                      aria-label="Next month"
                      className="rounded p-1 hover:bg-surface-2 disabled:opacity-40"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Downline inspection context banner */}
        {isDownline ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-muted-foreground">
                Viewing{" "}
                <strong className="font-semibold text-foreground">
                  <Sensitive kind="name">{inspectedPerson?.name ?? "Team member"}</Sensitive>
                </strong>
                &rsquo;s {activeBoard === "customer" ? "customer" : "recruiting"} pipeline
              </span>
              {isPrivateDownline ? (
                <ToneChip tone="warn">Private</ToneChip>
              ) : isReadOnlyDownline ? (
                <ToneChip tone="info">View only</ToneChip>
              ) : null}
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => onUpdateSearch({ person: undefined, scope: undefined })}
              className="h-7 gap-1 px-2 text-xs"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to my pipeline
            </Button>
          </div>
        ) : null}
      </header>

      {/* Content */}
      {isRecruitingLockedView ? (
        <div className="mx-auto w-full max-w-lg py-6">
          <EmptyState
            className="border border-line bg-surface"
            icon={<Lock />}
            title="Recruiting pipeline is locked"
            body="Start building your customer base first — Recruiting pipeline unlocks once you sponsor your first team member."
            action={
              <Button type="button" size="sm" onClick={() => onUpdateSearch({ board: "customer" })}>
                Open Customer Pipeline
              </Button>
            }
          />
        </div>
      ) : isPrivateDownline ? (
        <div className="mx-auto w-full max-w-lg py-6">
          <EmptyState
            className="border border-line bg-surface"
            icon={<ShieldAlert />}
            title="Pipeline kept private"
            body={
              <>
                <Sensitive kind="name">{inspectedPerson?.name ?? "This team member"}</Sensitive>{" "}
                keeps their {activeBoard === "customer" ? "customer" : "recruiting"} pipeline
                private.
              </>
            }
            action={
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onUpdateSearch({ person: undefined, scope: undefined })}
              >
                Back to my pipeline
              </Button>
            }
          />
        </div>
      ) : (
        <>
          {/* Adaptive Team & Personal Monthly Goal Header (F10) */}
          <GoalHeader
            board={activeBoard}
            scope={activeScope}
            month={month}
            inspectedName={isDownline ? (inspectedPerson?.name ?? null) : null}
          />

          {activeBoard === "recruiting" && !isDownline ? <StatRequestsPanel /> : null}

          {boardData ? (
            activeView === "board" ? (
              <BoardView
                board={boardData as unknown as import("@/data").PipelineBoard<string>}
                month={month}
                def={def}
                move={handleMove}
                readOnly={isReadOnlyDownline}
                onAddCard={isReadOnlyDownline ? undefined : (col) => setPickerTarget(col)}
                stepConversions={stepConversions}
                columnConversions={columnConversions}
                onClickConversion={(stepKey) => {
                  setFocusStepKey(stepKey);
                  setHotspotsOpen(true);
                }}
                onOpenCard={(card) => setOpenPersonId(card.personId)}
              >
                {activeBoard === "customer" ? customerMover.dialog : recruitingMover.dialog}
              </BoardView>
            ) : (
              <ListView
                board={activeBoard}
                columns={flatBoardColumns}
                allColumns={boardData.columns}
                bands={def.bands}
                readOnly={isReadOnlyDownline}
                onOpenCard={(card) => setOpenPersonId(card.personId)}
                onMove={(card, to) => handleMove(card.personId, card.name, to)}
                onTakeOffBoard={(t) => setTakeOffTarget({ target: t })}
              />
            )
          ) : (
            <EmptyState
              title="No pipeline data for this selection"
              body="Switch back to your own team or pick another view."
            />
          )}
        </>
      )}

      {/* Unified Card Sheet (F12) */}
      <CardSheet
        board={activeBoard}
        card={activeSheetEntry?.card ?? null}
        columnLabel={activeSheetEntry?.columnLabel ?? ""}
        columns={boardData?.columns ?? []}
        bands={def.bands}
        readOnly={isReadOnlyDownline}
        onClose={() => setOpenPersonId(null)}
        onMove={(c, to) => handleMove(c.personId, c.name, to)}
        onTakeOffBoard={(t) => {
          setOpenPersonId(null);
          setTakeOffTarget({ target: t });
        }}
        onSwitchBoard={(nextBoard) => {
          if (nextBoard === "recruiting" && !recruitingUnlocked) return;
          setOpenPersonId(null);
          onUpdateSearch({ board: nextBoard });
        }}
      />

      {/* Per-column '+' Contact Picker (F12) */}
      <ContactPickerDialog
        open={!!pickerTarget}
        onOpenChange={(o) => !o && setPickerTarget(null)}
        board={activeBoard}
        targetColumn={pickerTarget}
        boardCardsByPersonId={pickerExistingMap}
      />

      {/* Take off the board / Revisit Timer Dialog (F13) */}
      <TakeOffBoardDialog
        target={takeOffTarget?.target ?? null}
        initialOutcome={takeOffTarget?.initialOutcome}
        onOpenChange={(o) => !o && setTakeOffTarget(null)}
      />

      {/* Interactive Hotspots Dialog (F11) */}
      <HotspotsDialog
        open={hotspotsOpen}
        onOpenChange={setHotspotsOpen}
        board={activeBoard}
        scope={activeScope}
        periodDays={periodDays}
        onPeriodChange={setPeriodDays}
        focusStepKey={focusStepKey}
      />

      {/* Board settings dialogs */}
      <CustomizeStepsDialog
        open={stepsDialogOpen}
        onOpenChange={setStepsDialogOpen}
        kind={activeBoard}
      />
      {teamSettings ? (
        <TeamGoalsDialog
          open={targetsDialogOpen}
          onOpenChange={setTargetsDialogOpen}
          settings={teamSettings}
        />
      ) : null}
    </div>
  );
}

function NoPipeline() {
  return (
    <div className="mx-auto grid w-full max-w-lg px-4 py-10">
      <EmptyState
        className="border border-line bg-surface"
        icon={<Lock />}
        title="Your pipeline opens when you register"
        body="As a candidate you follow the Getting Started path; once you register as an apprentice, your Customer Pipeline opens here."
      />
    </div>
  );
}
