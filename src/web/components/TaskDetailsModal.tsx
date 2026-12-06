import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isReadOnlyTask, isWorkingCopyTask, type AcceptanceCriterion, type Milestone, type Task, type TaskComment } from "../../types";
import { type TaskDetail, taskDependencyGraph, taskReadiness } from "../../core/task-detail";
import Modal from "./Modal";
import { apiClient, ApiError, NetworkError, readDemotionFailureCause, readMovedFailureState, type SchemaTaskWrite } from "../lib/api";
import type { FieldValue as RegistryFieldValue } from "../../schema/field-registry.ts";
import { parseSections, type ChecklistItem, type LogEntry, type LogInput, type SectionValue } from "../../markdown/sections.ts";
import { useSchema } from "./schema/SchemaProvider.tsx";
import SchemaSidebar from "./schema/SchemaSidebar.tsx";
import SchemaSections from "./schema/SchemaSections.tsx";
import FieldInput from "./schema/FieldInput.tsx";
import { buildTaskIdIndex, resolveTaskReference } from "../utils/task-id-links";
import { findDirectSubtasks, findParentTask } from "../../utils/task-subtasks.ts";
import { formatReadinessBlockers } from "../../utils/readiness.ts";
import { isTerminalStatus } from "../../utils/terminal-status.ts";
import TaskDisplayTitle from "./schema/TaskDisplayTitle.tsx";
import TaskRelationshipTree from "./TaskRelationshipTree.tsx";
import TaskUpdates from "./schema/TaskUpdates.tsx";
import TaskHistory from "./schema/TaskHistory.tsx";
import LanguageToggle from "./schema/LanguageToggle.tsx";
import EnumBadge from "./schema/EnumBadge.tsx";
import UserChip from "./schema/UserChip.tsx";
import { identityDividerClass } from "./task-identity.ts";
import { daysFromToday } from "../utils/date-display.ts";
import { useSnapshotMode } from "../contexts/SnapshotModeContext.tsx";
import { publishedTask } from "../../export/html-snapshot-render.ts";

interface Props {
  task?: Task | TaskDetail; // Optional for create mode
  isOpen: boolean;
  onClose: () => void;
  onSaved?: () => Promise<void> | void; // refresh callback
  onSubmit?: (taskData: SchemaTaskWrite) => Promise<void>; // For creating new tasks
  onArchive?: () => Promise<void> | void; // For archiving tasks
  onDependencyCleanup?: (taskId: string, cleanedTaskIds: string[]) => void; // Reports records that lost a reference
  availableStatuses?: string[]; // Available statuses for new tasks
  availableTasks?: Task[]; // Shared task corpus for dependency selection
  onNavigateToTask?: (task: Task) => void; // Opens another task, preserving close/back context
  onInternalLink?: (href: string) => void; // Route a task link within an offline HTML file
  onProposeEdit?: (task: Task) => void; // Standalone HTML review copy only
  isDraftMode?: boolean; // Whether creating a draft
  availableMilestones?: string[];
  availablePriorities?: string[];
  availableTypes?: string[];
  availableProjects?: string[];
  milestoneEntities?: Milestone[];
  archivedMilestoneEntities?: Milestone[];
  definitionOfDoneDefaults?: string[];
  defaultAssignee?: string[];
  dateFormat?: string;
}

type Mode = "preview" | "edit" | "create";

type TaskDetailsFormState = {
  title: string;
  description: string;
  plan: string;
  notes: string;
  displayComments: TaskComment[];
  finalSummary: string;
  criteria: AcceptanceCriterion[];
  definitionOfDone: AcceptanceCriterion[];
  status: string;
  assignee: string[];
  labels: string[];
  priority: string;
  taskType: string;
  project: string;
  dependencies: string[];
  references: string[];
  modifiedFiles: string[];
  milestone: string;
  dueDate: string;
};

// Shared empty defaults. A `= []` default parameter allocates a fresh array on every render, so
// every memo and effect keyed on it re-runs each time; combined with a state update in that chain
// the modal spins until React aborts with "Maximum update depth exceeded".
const EMPTY_STATUSES: string[] = [];
const EMPTY_TASKS: Task[] = [];

const areJsonEqual = (first: unknown, second: unknown): boolean => JSON.stringify(first) === JSON.stringify(second);

/** A past date only reads as overdue when the field's overdue_when rule says so (a closed task is not late). */
function relativeDueLabel(date: string, overdue: boolean): string {
	const delta = daysFromToday(date) ?? 0;
	if (delta < 0) return overdue ? `${-delta} ${delta === -1 ? "day" : "days"} overdue` : `Due ${date}`;
	return delta === 0 ? "Due today" : `Due in ${delta} ${delta === 1 ? "day" : "days"}`;
}

type SchemaTask = Task & {
  fields?: Record<string, RegistryFieldValue>;
  sections?: Record<string, SectionValue>;
  other?: string;
};

function readSchemaFieldValues(
  task: Task | TaskDetail | undefined,
  registry: ReturnType<typeof useSchema>["registry"],
  isDraftMode: boolean | undefined,
): Record<string, RegistryFieldValue | null> {
  const values: Record<string, RegistryFieldValue | null> = {};
  const supplied = (task as SchemaTask | undefined)?.fields;
  for (const [key, definition] of Object.entries(registry.schema.fields)) {
    const stored = supplied?.[key] ?? (task ? registry.getField(task, key) : undefined);
    if (stored !== undefined) values[key] = stored;
    else if (!task && definition.default !== undefined) values[key] = definition.default as RegistryFieldValue;
  }
  if (!task) {
    const defaultUser = registry.schema.users.find((user) => user.default)?.handle;
    if (defaultUser && values.assignee === undefined) values.assignee = [defaultUser];
    if (defaultUser && values.reporter === undefined) values.reporter = defaultUser;
    if (isDraftMode) values.status = "Draft";
  }
  return values;
}

function readSchemaSectionValues(task: Task | TaskDetail | undefined, schema: ReturnType<typeof useSchema>["schema"]): { sections: Record<string, SectionValue>; other: string } {
  const supplied = task as SchemaTask | undefined;
  if (supplied?.sections) return { sections: supplied.sections, other: supplied.other ?? "" };
  const parsed = task?.rawContent ? parseSections(task.rawContent, schema) : null;
  const sections: Record<string, SectionValue> = {};
  for (const [id, definition] of Object.entries(schema.sections)) {
    const fromSource = parsed?.sections[id];
    if (fromSource && (typeof fromSource === "string" ? fromSource.trim() : fromSource.length > 0)) sections[id] = fromSource;
    else if (id === "description" && task?.description) sections[id] = task.description;
    else if (id === "acceptance" && task?.acceptanceCriteriaItems) sections[id] = task.acceptanceCriteriaItems;
    else if (id === "log" && task?.comments) sections[id] = task.comments.map((comment) => ({ author: comment.author ?? "", date: comment.createdDate.slice(0, 10), createdAt: comment.createdDate, body: comment.body }));
    else sections[id] = definition.kind === "markdown" ? "" : [];
  }
  return { sections, other: supplied?.other ?? "" };
}

const isEditableKeyboardTarget = (target: EventTarget | null): boolean =>
  target instanceof Element &&
  target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])') !== null;

const preserveDirtyRefreshValue = <T,>(
  current: T,
  previous: T,
  next: T,
  isEqual: (first: T, second: T) => boolean = Object.is,
): T => (isEqual(current, previous) ? next : current);

const preserveDirtyRecord = <T,>(current: Record<string, T>, previous: Record<string, T>, next: Record<string, T>): Record<string, T> => {
  const merged: Record<string, T> = { ...next };
  for (const key of new Set([...Object.keys(current), ...Object.keys(previous)])) {
    if (areJsonEqual(current[key], previous[key])) continue;
    const value = current[key];
    if (value === undefined) delete merged[key];
    else merged[key] = value;
  }
  return merged;
};

const buildTaskDetailsFormState = ({
  task,
  isCreateMode,
  isDraftMode,
  availableStatuses,
  defaultDefinitionOfDone,
  createModeAssignee,
}: {
  task?: Task | TaskDetail;
  isCreateMode: boolean;
  isDraftMode?: boolean;
  availableStatuses?: string[];
  defaultDefinitionOfDone: AcceptanceCriterion[];
  createModeAssignee: string[];
}): TaskDetailsFormState => ({
  title: task?.title || "",
  description: task?.description || "",
  plan: task?.implementationPlan || "",
  notes: task?.implementationNotes || "",
  displayComments: task?.comments ?? [],
  finalSummary: task?.finalSummary || "",
  criteria: task?.acceptanceCriteriaItems || [],
  definitionOfDone: task?.definitionOfDoneItems || (isCreateMode ? defaultDefinitionOfDone : []),
  status: isDraftMode ? "Draft" : (task?.status || (availableStatuses?.[0] || "To Do")),
  assignee: task?.assignee || createModeAssignee,
  labels: task?.labels || [],
  priority: task?.priority || "",
  taskType: task?.type || "",
  project: task?.project || "",
  dependencies: task?.dependencies || [],
  references: task?.references || [],
  modifiedFiles: task?.modifiedFiles || [],
  milestone: task?.milestone || "",
  dueDate: task?.dueDate || "",
});

export const TaskDetailsModal: React.FC<Props> = ({
  task,
  isOpen,
  onClose,
  onSaved,
  onSubmit,
  onArchive,
  onDependencyCleanup,
  availableStatuses = EMPTY_STATUSES,
  availableTasks = EMPTY_TASKS,
  onNavigateToTask,
  onInternalLink,
  onProposeEdit,
  milestoneEntities,
  isDraftMode,
  definitionOfDoneDefaults,
  defaultAssignee,
  dateFormat,
}) => {
  const snapshotMode = useSnapshotMode();
  const { schema, registry } = useSchema();
  const isCreateMode = !task;
  const schemaFieldBaseline = useMemo(() => readSchemaFieldValues(task, registry, isDraftMode), [task, registry, isDraftMode]);
  const [schemaFields, setSchemaFields] = useState<Record<string, RegistryFieldValue | null>>(schemaFieldBaseline);
  const schemaFieldBaselineRef = useRef(schemaFieldBaseline);
  const schemaSectionBaseline = useMemo(() => readSchemaSectionValues(task, schema), [task, schema]);
  const [schemaSections, setSchemaSections] = useState(schemaSectionBaseline.sections);
  const schemaSectionBaselineRef = useRef(schemaSectionBaseline.sections);
  const [pendingLog, setPendingLog] = useState<{ section: string; entry: LogInput } | null>(null);
  const [logDrafts, setLogDrafts] = useState<Record<string, boolean>>({});
  const [moreOpen, setMoreOpen] = useState(false);
  const mainColumnRef = useRef<HTMLDivElement>(null);
  const sideColumnRef = useRef<HTMLDivElement>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  // A task from another branch or in the archive is shown but cannot be changed here.
  const isReadOnly = snapshotMode ? !onProposeEdit : (task ? isReadOnlyTask(task) : false);
  // Promoting a draft replaces it with a new task ID, which the Drafts page does through its own
  // Promote action, so the popup shows the draft status without turning the field into a second one.
  const isOpenDraft = (task?.status ?? "").trim().toLowerCase() === "draft";
  const demotionIdentity = [isOpen ? "open" : "closed", task?.id, task?.source, task?.branch, isOpenDraft ? "draft" : "task"].join("\0");
  const demotionIdentityRef = useRef(demotionIdentity);
  demotionIdentityRef.current = demotionIdentity;
  const [mode, setMode] = useState<Mode>(isCreateMode ? "create" : "preview");
  const viewMode: Mode = mode;
  const modeRef = useRef(mode);
  const previousTaskId = useRef(task?.id ?? "");
  const previousIsOpen = useRef(isOpen);
  const formBaselineRef = useRef<TaskDetailsFormState | null>(null);
  const activeDemotionRequest = useRef<{ identity: string } | null>(null);
  const [saving, setSaving] = useState(false);
	const [checklistBusy, setChecklistBusy] = useState(false);
	const checklistBusyRef = useRef(false);
  const [demoting, setDemoting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Title field for create mode
  const [title, setTitle] = useState(task?.title || "");

  // Editable fields (edit mode)
  const [description, setDescription] = useState(task?.description || "");
  const [plan, setPlan] = useState(task?.implementationPlan || "");
  const [notes, setNotes] = useState(task?.implementationNotes || "");
  const [, setDisplayComments] = useState<TaskComment[]>(task?.comments ?? []);
  const [commentBody, setCommentBody] = useState("");
  const [commentAuthor, setCommentAuthor] = useState("");
  const [, setCommentSaving] = useState(false);
  const [commentsChanged, setCommentsChanged] = useState(false);
  const preserveEditModeAfterCommentRefresh = useRef(false);
  const [finalSummary, setFinalSummary] = useState(task?.finalSummary || "");
  const [criteria, setCriteria] = useState<AcceptanceCriterion[]>(task?.acceptanceCriteriaItems || []);
  const defaultDefinitionOfDone = useMemo(
    () => (definitionOfDoneDefaults ?? []).map((text, index) => ({ index: index + 1, text, checked: false })),
    [definitionOfDoneDefaults],
  );
  // Create mode starts with the configured defaultAssignee already in the field, as ordinary
  // removable chips, so emptying it says "unassigned" instead of "no opinion".
  const createModeAssignee = useMemo(
    () => (isCreateMode ? (defaultAssignee ?? []) : []),
    [isCreateMode, defaultAssignee],
  );
  const initialDefinitionOfDone = task?.definitionOfDoneItems ?? (isCreateMode ? defaultDefinitionOfDone : []);
  const [definitionOfDone, setDefinitionOfDone] = useState<AcceptanceCriterion[]>(initialDefinitionOfDone);
  // Sidebar metadata (inline edit)
  const [status, setStatus] = useState(isDraftMode ? "Draft" : (task?.status || (availableStatuses?.[0] || "To Do")));
  const [assignee, setAssignee] = useState<string[]>(task?.assignee || createModeAssignee);
  const [labels, setLabels] = useState<string[]>(task?.labels || []);
  const [priority, setPriority] = useState<string>(task?.priority || "");
  const [taskType, setTaskType] = useState<string>(task?.type || "");
  const [project, setProject] = useState<string>(task?.project || "");
  const [dependencies, setDependencies] = useState<string[]>(task?.dependencies || []);
  const [references, setReferences] = useState<string[]>(task?.references || []);
  const [modifiedFiles, setModifiedFiles] = useState<string[]>(task?.modifiedFiles || []);
  const [milestone, setMilestone] = useState<string>(task?.milestone || "");
  const [dueDate, setDueDate] = useState<string>(task?.dueDate || "");

  // Both derived at read time and delivered with the task itself, so there is nothing to resolve
  // or fetch here: the verdict the modal shows is the one every other surface shows.
  const dependencyGraph = taskDependencyGraph(task);
	const readiness = taskReadiness(task);
	const shownReadiness = readiness && (readiness.isReady || readiness.isBlocked) &&
		Array.isArray(schemaFields.dependencies) && schemaFields.dependencies.length > 0 &&
		schemaFields.dependencies.join(",") === (task?.dependencies ?? []).join(",") &&
		schemaFields.status === (task?.status ?? "") ? readiness : null;
	const readinessLabel = !task || isTerminalStatus(task.status, availableStatuses) ? undefined
		: shownReadiness?.isBlocked ? formatReadinessBlockers(shownReadiness)
		: task.status.toLowerCase() === "blocked" ? "Blocked"
		: shownReadiness?.isReady ? "Ready to start"
		: task.dependencies?.length ? "Readiness pending save" : undefined;
  const localAvailableTasks = useMemo(() => {
    const local = availableTasks.filter(isWorkingCopyTask);
    const index = buildTaskIdIndex(local);
    return local.filter((candidate) => resolveTaskReference(index, candidate.id) === candidate);
  }, [availableTasks]);

  // Hierarchy is derived from the shared corpus rather than the task payload: the single-task
  // API does not carry parent/subtask fields, while the list the modal already receives does.
  const parentTask = useMemo(
    () => (task ? findParentTask(task, availableTasks) : null),
    [task, availableTasks],
  );

  const subtasks = useMemo(
    () => (task ? findDirectSubtasks(task, availableTasks) : []),
    [task, availableTasks],
  );

  // Keep a baseline for dirty-check
  const baseline = useMemo(() => ({
    title: task?.title || "",
    description: task?.description || "",
    plan: task?.implementationPlan || "",
    notes: task?.implementationNotes || "",
    finalSummary: task?.finalSummary || "",
    dueDate: task?.dueDate || "",
    criteria: JSON.stringify(task?.acceptanceCriteriaItems || []),
    definitionOfDone: JSON.stringify(task?.definitionOfDoneItems || (isCreateMode ? defaultDefinitionOfDone : [])),
  }), [task, defaultDefinitionOfDone, isCreateMode]);

  const isDirty = useMemo(() => {
    return (
      title !== baseline.title ||
      description !== baseline.description ||
      plan !== baseline.plan ||
      notes !== baseline.notes ||
      finalSummary !== baseline.finalSummary ||
      dueDate !== baseline.dueDate ||
      !areJsonEqual(schemaFields, schemaFieldBaseline) ||
      !areJsonEqual(schemaSections, schemaSectionBaseline.sections) ||
      JSON.stringify(criteria) !== baseline.criteria ||
      JSON.stringify(definitionOfDone) !== baseline.definitionOfDone
    );
  }, [title, description, plan, notes, finalSummary, dueDate, criteria, definitionOfDone, baseline, schemaFields, schemaFieldBaseline, schemaSections, schemaSectionBaseline]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  // The columns scroll on their own on large screens, so opening another task starts both at the top.
  useEffect(() => {
    if (!isOpen) return;
    mainColumnRef.current?.scrollTo?.(0, 0);
    sideColumnRef.current?.scrollTo?.(0, 0);
  }, [isOpen, task?.id]);

  useEffect(
    () => () => {
      activeDemotionRequest.current = null;
    },
    [],
  );

  useEffect(() => {
    activeDemotionRequest.current = null;
    setDemoting(false);
  }, [demotionIdentity]);

  // Intercept Escape to cancel edit (not close modal) when in edit mode
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (mode === "edit" && (e.key === "Escape")) {
        e.preventDefault();
        e.stopPropagation();
        handleCancelEdit();
      }
      if (mode === "edit" && ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s")) {
        e.preventDefault();
        e.stopPropagation();
        void handleSave();
      }
      if (mode !== "preview" || isEditableKeyboardTarget(e.target)) {
        return;
      }
      if (!isReadOnly && e.key.toLowerCase() === "e" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        setMode("edit");
      }
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true } as any);
  }, [mode, title, description, plan, notes, finalSummary, criteria, definitionOfDone, status, availableStatuses, isReadOnly]);

  // Reset local state when task changes or modal opens
  useEffect(() => {
    const nextTaskId = task?.id ?? "";
    const nextFormState = buildTaskDetailsFormState({
      task,
      isCreateMode,
      isDraftMode,
      availableStatuses,
      defaultDefinitionOfDone,
      createModeAssignee,
    });
    const previousFormState = formBaselineRef.current;
    const sameOpenModalRefresh =
      Boolean(previousFormState) && isOpen && previousIsOpen.current && previousTaskId.current === nextTaskId;
    const shouldPreserveEditMode =
      !isCreateMode &&
      sameOpenModalRefresh &&
      (modeRef.current === "edit" || preserveEditModeAfterCommentRefresh.current);

    if (sameOpenModalRefresh && previousFormState) {
      const previousFields = schemaFieldBaselineRef.current;
      const previousSections = schemaSectionBaselineRef.current;
      setSchemaFields((current) => preserveDirtyRecord(current, previousFields, schemaFieldBaseline));
      schemaFieldBaselineRef.current = schemaFieldBaseline;
      setSchemaSections((current) => preserveDirtyRecord(current, previousSections, schemaSectionBaseline.sections));
      schemaSectionBaselineRef.current = schemaSectionBaseline.sections;
      setTitle((current) => preserveDirtyRefreshValue(current, previousFormState.title, nextFormState.title));
      setDescription((current) =>
        preserveDirtyRefreshValue(current, previousFormState.description, nextFormState.description),
      );
      setPlan((current) => preserveDirtyRefreshValue(current, previousFormState.plan, nextFormState.plan));
      setNotes((current) => preserveDirtyRefreshValue(current, previousFormState.notes, nextFormState.notes));
      setDisplayComments(nextFormState.displayComments);
      setCommentSaving(false);
      setCommentsChanged(false);
      setFinalSummary((current) =>
        preserveDirtyRefreshValue(current, previousFormState.finalSummary, nextFormState.finalSummary),
      );
      setCriteria((current) =>
        preserveDirtyRefreshValue(current, previousFormState.criteria, nextFormState.criteria, areJsonEqual),
      );
      setDefinitionOfDone((current) =>
        preserveDirtyRefreshValue(
          current,
          previousFormState.definitionOfDone,
          nextFormState.definitionOfDone,
          areJsonEqual,
        ),
      );
      setStatus((current) => preserveDirtyRefreshValue(current, previousFormState.status, nextFormState.status));
      setAssignee((current) =>
        preserveDirtyRefreshValue(current, previousFormState.assignee, nextFormState.assignee, areJsonEqual),
      );
      setLabels((current) =>
        preserveDirtyRefreshValue(current, previousFormState.labels, nextFormState.labels, areJsonEqual),
      );
      setPriority((current) => preserveDirtyRefreshValue(current, previousFormState.priority, nextFormState.priority));
      setTaskType((current) => preserveDirtyRefreshValue(current, previousFormState.taskType, nextFormState.taskType));
      setProject((current) => preserveDirtyRefreshValue(current, previousFormState.project, nextFormState.project));
      setDependencies((current) =>
        preserveDirtyRefreshValue(current, previousFormState.dependencies, nextFormState.dependencies, areJsonEqual),
      );
      setReferences((current) =>
        preserveDirtyRefreshValue(current, previousFormState.references, nextFormState.references, areJsonEqual),
      );
      setModifiedFiles((current) =>
        preserveDirtyRefreshValue(
          current,
          previousFormState.modifiedFiles,
          nextFormState.modifiedFiles,
          areJsonEqual,
        ),
      );
      setMilestone((current) =>
        preserveDirtyRefreshValue(current, previousFormState.milestone, nextFormState.milestone),
      );
      setDueDate((current) => preserveDirtyRefreshValue(current, previousFormState.dueDate, nextFormState.dueDate));
      setMode(shouldPreserveEditMode ? "edit" : isCreateMode ? "create" : modeRef.current);
      preserveEditModeAfterCommentRefresh.current = false;
      previousTaskId.current = nextTaskId;
      previousIsOpen.current = isOpen;
      formBaselineRef.current = nextFormState;
      setError(null);
      return;
    }

    setTitle(nextFormState.title);
    setSchemaFields(schemaFieldBaseline);
    schemaFieldBaselineRef.current = schemaFieldBaseline;
    setSchemaSections(schemaSectionBaseline.sections);
    schemaSectionBaselineRef.current = schemaSectionBaseline.sections;
    setPendingLog(null);
    setLogDrafts({});
    setFieldErrors({});
    setDescription(nextFormState.description);
    setPlan(nextFormState.plan);
    setNotes(nextFormState.notes);
    setDisplayComments(nextFormState.displayComments);
    setCommentBody("");
    setCommentAuthor("");
    setCommentSaving(false);
    setCommentsChanged(false);
    setFinalSummary(nextFormState.finalSummary);
    setCriteria(nextFormState.criteria);
    setDefinitionOfDone(nextFormState.definitionOfDone);
    setStatus(nextFormState.status);
    setAssignee(nextFormState.assignee);
    setLabels(nextFormState.labels);
    setPriority(nextFormState.priority);
    setTaskType(nextFormState.taskType);
    setProject(nextFormState.project);
    setDependencies(nextFormState.dependencies);
    setReferences(nextFormState.references);
    setModifiedFiles(nextFormState.modifiedFiles);
    setMilestone(nextFormState.milestone);
    setDueDate(nextFormState.dueDate);
    setMode(isCreateMode ? "create" : "preview");
    preserveEditModeAfterCommentRefresh.current = false;
    previousTaskId.current = nextTaskId;
    previousIsOpen.current = isOpen;
    formBaselineRef.current = nextFormState;
    setError(null);
  }, [task, isOpen, isCreateMode, isDraftMode, availableStatuses, defaultDefinitionOfDone, createModeAssignee, schemaFieldBaseline, schemaSectionBaseline]);

  const refreshAfterCommentChange = useCallback(() => {
    if (!commentsChanged) return;
    setCommentsChanged(false);
    if (onSaved) void onSaved();
  }, [commentsChanged, onSaved]);

  const hasCommentDraft = commentBody.trim() !== "" || commentAuthor.trim() !== "";
  // Nothing is persisted while creating, so any entered field is unsaved work.
  const hasCreateModeEntries =
    isCreateMode &&
    (title.trim() !== "" ||
      taskType.trim() !== "" ||
      priority.trim() !== "" ||
      project.trim() !== "" ||
      milestone.trim() !== "" ||
      dueDate.trim() !== "" ||
      // The prefilled default is not the user's work, but removing or replacing it is.
      !areJsonEqual(assignee, createModeAssignee) ||
      labels.length > 0 ||
      dependencies.length > 0 ||
      references.length > 0 ||
      modifiedFiles.length > 0);
  const hasUnsavedEdits =
    ((mode === "edit" || mode === "create") && (isDirty || hasCommentDraft || hasCreateModeEntries)) || Object.values(logDrafts).some(Boolean);
	const navigateToRelatedTask = (related: Task) => {
		if (hasUnsavedEdits && !window.confirm("Discard unsaved changes and leave this task?")) return;
		onNavigateToTask?.(related);
	};

  // Links inside the modal (dependency chips, auto-linked task IDs in markdown) leave this
  // task behind, so they ask the same question closing does before the navigation happens.
  const confirmNavigationAwayFromEdits = (event: React.MouseEvent<HTMLElement>) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
    if (!link) return;
    if (link.target && link.target !== "_self") return;
    const localHref = link.getAttribute("href") ?? "";
    if (onInternalLink && /^\/(?:tasks|board)\/[A-Za-z0-9._-]+(?:\/[^/?#]+)?$/.test(localHref)) {
      if (hasUnsavedEdits && !window.confirm("Discard unsaved changes and leave this task?")) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      onInternalLink(localHref);
      return;
    }
    if (!hasUnsavedEdits) return;
    const destination = new URL(link.href, window.location.href);
    if (destination.protocol !== "http:" && destination.protocol !== "https:") return;
    // Same-page anchors (markdown heading links) do not unload the form.
    if (destination.pathname === window.location.pathname && destination.search === window.location.search) return;
    if (window.confirm("Discard unsaved changes and leave this task?")) return;
    event.preventDefault();
    event.stopPropagation();
  };

  const handleCancelEdit = () => {
    if (demoting) return;
    if (isDirty) {
      const confirmDiscard = window.confirm("Discard unsaved changes?");
      if (!confirmDiscard) return;
    }
    if (isCreateMode) {
      // In create mode, close the modal on cancel
      onClose();
    } else {
      setTitle(task?.title || "");
      setSchemaFields(schemaFieldBaseline);
      setSchemaSections(schemaSectionBaseline.sections);
      setPendingLog(null);
      setLogDrafts((current) => logSectionId && current[logSectionId] ? { [logSectionId]: true } : {});
      setFieldErrors({});
      setDescription(task?.description || "");
      setPlan(task?.implementationPlan || "");
      setNotes(task?.implementationNotes || "");
      setCommentBody("");
      setCommentAuthor("");
      setFinalSummary(task?.finalSummary || "");
      setDueDate(task?.dueDate || "");
      setCriteria(task?.acceptanceCriteriaItems || []);
      setDefinitionOfDone(task?.definitionOfDoneItems || []);
      setMode("preview");
      refreshAfterCommentChange();
    }
  };

  const handleSave = async () => {
    if (demoting) return;
    setSaving(true);
    setError(null);
    setFieldErrors({});

    // Validation for create mode
    if (isCreateMode && !String(schemaFields.title ?? "").trim()) {
      setError("Title is required");
      setSaving(false);
      return;
    }

    try {
      if (snapshotMode && task && onProposeEdit) {
        let proposal = publishedTask(task, schema, task.source === "archived");
        for (const [key, value] of Object.entries(schemaFields)) {
          if (schema.fields[key]?.managed || areJsonEqual(value, schemaFieldBaseline[key])) continue;
          proposal = value === null ? registry.clearField(proposal, key) : registry.setField(proposal, key, value);
        }
        proposal.sections = { ...schemaSections };
        onProposeEdit(proposal);
        setMode("preview");
        setCommentsChanged(false);
        return;
      }
      if (isCreateMode && onSubmit) {
        const fields = Object.fromEntries(Object.entries(schemaFields).filter(([key, value]) =>
          key !== "title" && !schema.fields[key]?.managed && value !== null && value !== undefined && value !== "",
        ));
        const sections: Record<string, string> = {};
        const checklist: NonNullable<SchemaTaskWrite["checklist"]> = [];
        for (const [id, definition] of Object.entries(schema.sections)) {
          const value = schemaSections[id];
          if (definition.kind === "markdown" && typeof value === "string" && value.trim()) sections[id] = value;
          if (definition.kind === "checklist" && Array.isArray(value)) {
            const items = value.filter((item): item is AcceptanceCriterion => "checked" in item && Boolean(item.text.trim()));
            for (const item of items) checklist.push({ section: id, op: "add", text: item.text.trim() });
            items.forEach((item, index) => { if (item.checked) checklist.push({ section: id, op: "check", index: index + 1 }); });
          }
        }
        await onSubmit({
          title: String(schemaFields.title).trim(),
          fields,
          ...(Object.keys(sections).length ? { sections } : {}),
          ...(checklist.length ? { checklist } : {}),
          ...(pendingLog ? { update: { section: pendingLog.section, ...pendingLog.entry } } : {}),
        });
        onClose();
      } else if (task) {
        const fieldChanges = Object.fromEntries(Object.entries(schemaFields).filter(([key, value]) =>
          !schema.fields[key]?.managed && !areJsonEqual(value, schemaFieldBaseline[key]),
        ));
        const markdownChanges: Record<string, string> = {};
        const checklistChanges: NonNullable<SchemaTaskWrite["checklist"]> = [];
        for (const [id, definition] of Object.entries(schema.sections)) {
          const current = schemaSections[id];
          const previous = schemaSectionBaseline.sections[id];
          if (areJsonEqual(current, previous)) continue;
          if (definition.kind === "markdown" && typeof current === "string") markdownChanges[id] = current;
          else if (definition.kind === "checklist" && Array.isArray(current)) {
            checklistChanges.push({ section: id, op: "replace", items: current.filter((item): item is AcceptanceCriterion => "checked" in item) });
          }
        }
        if (Object.keys(fieldChanges).length || Object.keys(markdownChanges).length || checklistChanges.length) {
          await apiClient.patchSchemaTask(task.id, {
            ...(Object.keys(fieldChanges).length ? { fields: fieldChanges } : {}),
            ...(Object.keys(markdownChanges).length ? { sections: markdownChanges } : {}),
            ...(checklistChanges.length ? { checklist: checklistChanges } : {}),
          });
        }
        setMode("preview");
        if (onSaved) await onSaved();
        setCommentsChanged(false);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 422 && typeof err.data === "object" && err.data !== null && "errors" in err.data) {
        const issues = (err.data as { errors?: Array<{ key: string; message: string }> }).errors ?? [];
        setFieldErrors(Object.fromEntries(issues.filter((issue) => issue.key.startsWith("fields.")).map((issue) => [issue.key.slice(7), issue.message])));
      }
      // Extract and display the error message from API response
      let errorMessage = 'Failed to save task';

      if (err instanceof Error) {
        errorMessage = err.message;
      } else if (typeof err === 'object' && err !== null && 'error' in err) {
        errorMessage = String((err as any).error);
      } else if (typeof err === 'string') {
        errorMessage = err;
      }

      setError(errorMessage);
    } finally {
      setSaving(false);
    }
  };

  const handleAppendLog = async (section: string, entry: LogInput) => {
    if (isReadOnly) throw new Error("This task is read-only.");
    if (snapshotMode) {
      const nextSections = { ...schemaSections, [section]: [...(Array.isArray(schemaSections[section]) ? schemaSections[section].filter((item): item is LogEntry => "body" in item) : []), { author: entry.author ?? "", date: entry.date ?? new Date().toISOString().slice(0, 10), createdAt: new Date().toISOString(), body: entry.body }] };
      setSchemaSections(nextSections);
      if (task && onProposeEdit) {
        const proposal = publishedTask(task, schema, task.source === "archived");
        proposal.sections = nextSections;
        onProposeEdit(proposal);
      }
      return;
    }
    if (!task) {
      if (pendingLog) throw new Error("Create the task before adding another log entry.");
      setPendingLog({ section, entry });
      setSchemaSections((current) => ({
        ...current,
        [section]: [...(Array.isArray(current[section]) ? current[section].filter((item): item is LogEntry => "body" in item) : []), {
          author: entry.author ?? "", date: entry.date ?? new Date().toISOString().slice(0, 10),
          createdAt: new Date().toISOString(), body: entry.body,
        }],
      }));
      return;
    }
    await apiClient.patchSchemaTask(task.id, { update: { section, body: entry.body, author: entry.author, date: entry.date } });
    if (onSaved) await onSaved();
  };

	const handleToggleChecklist = async (section: string, index: number, checked: boolean) => {
		if (!task || isReadOnly || checklistBusyRef.current) return;
		const previous = schemaSections[section];
		if (!Array.isArray(previous) || !previous.some((item) => "checked" in item && item.index === index)) return;
		checklistBusyRef.current = true;
		setChecklistBusy(true);
		setError(null);
		setSchemaSections((current) => ({ ...current, [section]: (current[section] as ChecklistItem[]).map((item) => item.index === index ? { ...item, checked } : item) }));
		try {
			await apiClient.patchSchemaTask(task.id, { checklist: [{ section, op: checked ? "check" : "uncheck", index }] });
		} catch (failure) {
			if (previousTaskId.current === task.id) {
				setSchemaSections((current) => ({ ...current, [section]: previous }));
				setError(failure instanceof Error ? failure.message : String(failure));
			}
			return;
		} finally {
			checklistBusyRef.current = false;
			setChecklistBusy(false);
		}
		try {
			if (onSaved) await onSaved();
		} catch (failure) {
			if (previousTaskId.current === task.id) setError(`Checklist saved, but refresh failed: ${failure instanceof Error ? failure.message : String(failure)}`);
		}
	};

	const handleAddChecklist = async (section: string, text: string) => {
		if (isReadOnly || checklistBusyRef.current || !text.trim()) return;
		const previous = schemaSections[section];
		const items = Array.isArray(previous) ? previous.filter((item): item is ChecklistItem => "checked" in item) : [];
		const next = [...items, { index: items.length + 1, text: text.trim(), checked: false }];
		setSchemaSections((current) => ({ ...current, [section]: next }));
		if (!task) return;
		checklistBusyRef.current = true;
		setChecklistBusy(true);
		try {
			await apiClient.patchSchemaTask(task.id, { checklist: [{ section, op: "add", text: text.trim() }] });
			await onSaved?.();
		} catch (failure) {
			setSchemaSections((current) => ({ ...current, [section]: previous ?? [] }));
			setError(failure instanceof Error ? failure.message : String(failure));
		} finally {
			checklistBusyRef.current = false;
			setChecklistBusy(false);
		}
	};

	const handleDemote = async () => {
		if (!task || !canDemote || activeDemotionRequest.current !== null) return;
		if (!window.confirm(`Demote "${task.title}" to draft? It will be moved to the drafts folder.`)) return;

		const request = { identity: demotionIdentity };
		activeDemotionRequest.current = request;
		const isCurrentRequest = () =>
			activeDemotionRequest.current === request && demotionIdentityRef.current === request.identity;
		const finishWithRefreshWarning = async (message: string) => {
			window.dispatchEvent(new window.Event("drafts-updated"));
			try {
				if (onSaved) await onSaved();
			} catch (refreshError) {
				console.error("Task was demoted, but refreshing the Web UI failed", refreshError);
			}
			if (!isCurrentRequest()) return;
			try {
				window.alert(message);
			} catch {
				setError(message);
			}
			onClose();
		};
		setDemoting(true);
		setError(null);
		try {
			const { cleanedTaskIds } = await apiClient.demoteTask(task.id);
			if (!isCurrentRequest()) return;
			onDependencyCleanup?.(task.id, cleanedTaskIds);
			try {
				window.dispatchEvent(new window.Event("drafts-updated"));
				if (onSaved) await onSaved();
			} catch {
				await finishWithRefreshWarning(
					"The task was moved to drafts, but refreshing the view failed. Close this dialog and verify the draft before retrying.",
				);
				return;
			}
			if (!isCurrentRequest()) return;
			onClose();
		} catch (err) {
			if (!isCurrentRequest()) return;
			const demotionFailureState = readMovedFailureState(err, "demotionState");
			if (demotionFailureState) {
				const demotionFailureCause = readDemotionFailureCause(err);
				const message =
					demotionFailureState === "moved"
						? demotionFailureCause === "cleanup"
							? "The task was moved to drafts, but removing references from dependent tasks failed. Some dependent tasks may still reference it. The view was refreshed; check those tasks before retrying."
							: demotionFailureCause === "commit"
								? "The task was moved to drafts, but recording the Git commit failed. The view was refreshed; verify the draft before retrying."
								: "The task was moved to drafts, but a later step failed. The view was refreshed; verify the draft and dependent tasks before retrying."
						: "The demotion encountered a filesystem failure and may have left both task and draft copies. The view was refreshed; inspect them before retrying.";
				await finishWithRefreshWarning(message);
				return;
			}
			if (err instanceof NetworkError) {
				await finishWithRefreshWarning(
					"The demotion request may have succeeded, but its response was lost. Check the task and drafts views before retrying.",
				);
				return;
			}
			setError(err instanceof Error ? err.message : String(err));
		} finally {
			if (isCurrentRequest()) {
				activeDemotionRequest.current = null;
				setDemoting(false);
			}
		}
	};

  const handleArchive = async () => {
    if (demoting) return;
    if (!task || !onArchive) return;
    if (!window.confirm(`Archive "${task.title}"? It moves off the board. Its ID, record, dependencies, and references are kept.`)) return;
    setError(null);
    try {
      await onArchive();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

	const canDemote = Boolean(task && !snapshotMode && !isDraftMode && !isOpenDraft && !isReadOnly);

  const displayId = task?.id.replace(/^TASK-/i, "T-") ?? "";
  const cardIdField = schema.ui.board.card_id_field;
  const cardIdValue = cardIdField && typeof schemaFields[cardIdField] === "string" ? String(schemaFields[cardIdField]) : "";
  const logSectionId = Object.keys(schema.sections).find((id) => ["log", "update"].includes(schema.sections[id]?.kind ?? ""));
  const historySectionId = Object.keys(schema.sections).find((id) => schema.sections[id]?.kind === "history");
  const historyEntries = historySectionId && Array.isArray(schemaSections[historySectionId])
    ? schemaSections[historySectionId].filter((item): item is LogEntry => "body" in item)
    : [];
  const logEntries = logSectionId && Array.isArray(schemaSections[logSectionId])
    ? schemaSections[logSectionId].filter((item): item is LogEntry => "body" in item)
    : [];
  const dueValue = String(schemaFields.due_date ?? task?.dueDate ?? "");
  const dueOverdue = Boolean(task?.overdue?.includes("due_date"));
  const relativeDue = dueValue ? relativeDueLabel(dueValue, dueOverdue) : "";
  const ownerHandle = Array.isArray(schemaFields.assignee) ? schemaFields.assignee[0] : schemaFields.assignee;
  const ownerName = typeof ownerHandle === "string" ? schema.users.find((user) => user.handle === ownerHandle)?.name ?? ownerHandle : "";
  const clientName = String(schemaFields.project ?? "");
  const headerMeta = task ? <div className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-gray-600 dark:text-gray-300 ${parentTask ? "pl-[30px]" : ""}`}>
    {(["status", "tech_action", "side"] as const).map((key) => typeof schemaFields[key] === "string" && schemaFields[key] ? <EnumBadge key={key} fieldKey={key} value={String(schemaFields[key])} options={schema.fields[key]?.values} dot /> : null)}
    {dueValue ? <><span className="h-4 border-l border-gray-300 dark:border-gray-600" aria-hidden="true" /><span title={`Due ${dueValue}`} className={dueOverdue && relativeDue.endsWith("overdue") ? "font-medium text-red-600 dark:text-red-400" : ""}>{relativeDue}</span></> : null}
    {ownerName ? <UserChip>{ownerName}</UserChip> : null}
    {clientName ? <span>{clientName}</span> : null}
  </div> : null;
	// While editing, the title pair replaces the read-only title in the header; the label row above the inputs is
	// h-5, so the heading drops by the same amount (mt-5) and centres on the h-10 inputs.
	const editingTitle = viewMode !== "preview";
	const titleKeys = Object.keys(schema.fields).filter((key) => key === "title" || schema.fields[key]?.translation_of === "title");
	const changedTitleKeys = titleKeys.filter((key) => schemaFields[key] !== schemaFieldBaseline[key]);
	const titleControls = editingTitle ? <div className={`grid min-w-0 gap-3 ${titleKeys.length > 1 ? "sm:grid-cols-2" : ""}`}>
		{titleKeys.map((key) => {
			const field = schema.fields[key];
			return <div key={key} className="min-w-0">
				<div className="flex h-5 items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
					<label htmlFor={`schema-field-${key}`}>{field?.lang ? `${field.lang.toUpperCase()} ` : ""}{field?.label ?? key}{field?.required ? " *" : ""}</label>
					{changedTitleKeys.length && !changedTitleKeys.includes(key) ? <span className="text-amber-700 dark:text-amber-300">· Check translation</span> : null}
				</div>
				<FieldInput compact fieldKey={key} value={schemaFields[key]} error={fieldErrors[key]} onChange={(value) => { setSchemaFields((current) => ({ ...current, [key]: value })); setFieldErrors((current) => ({ ...current, [key]: "" })); }} />
			</div>;
		})}
	</div> : undefined;
	const modalTitle = isCreateMode ? <span className="mt-5 flex h-10 items-center">{isDraftMode ? "Create New Draft" : "Create New Task"}</span> : <span className="flex min-w-0 items-start gap-2.5">
		{parentTask ? <span aria-hidden="true" data-header-connector className={`-mt-3 ml-1.5 ${editingTitle ? "h-[52px]" : "h-[26px]"} w-3.5 shrink-0 rounded-bl-[5px] border-b-[1.5px] border-l-[1.5px] border-gray-300 dark:border-gray-600`} /> : null}
		<span className={`flex min-w-0 text-[22px] leading-[1.3] ${editingTitle ? "mt-5 h-10 items-center" : "items-baseline"}`}>
			<span data-header-id className={`${identityDividerClass} shrink-0`}>{displayId}</span>
			<span className="sr-only">, </span>
			{cardIdValue && cardIdValue !== displayId ? <>
				<span className={`${identityDividerClass} shrink-0 text-blue-700 dark:text-blue-300`} data-card-id-field={cardIdField}>{cardIdValue}</span>
				<span className="sr-only">, </span>
			</> : null}
			{editingTitle ? null : <span className="min-w-0 truncate"><TaskDisplayTitle task={task} /></span>}
		</span>
	</span>;

  const editButton = (
    <button
      onClick={() => setMode("edit")}
      disabled={demoting}
      className="inline-flex items-center px-3 py-2 sm:px-4 border border-gray-300 dark:border-gray-600 rounded-lg text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-400 focus:ring-offset-2 dark:focus:ring-offset-gray-900 transition-colors duration-200"
      title="Edit"
    >
      <svg className="w-4 h-4 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
      </svg>
      Edit
    </button>
  );

  return (
    <Modal
      isOpen={isOpen}
	  scrollKey={task?.id ?? "create"}
      onClose={() => {
		if (demoting) return;
        // When in edit mode, confirm closing if dirty
        if (hasUnsavedEdits) {
          if (!window.confirm("Discard unsaved changes and close?")) return;
        }
        refreshAfterCommentChange();
        onClose();
      }}
      title={modalTitle}
      titleControls={titleControls}
	      headerTop={task && parentTask ? <button type="button" onClick={() => navigateToRelatedTask(parentTask)} disabled={!onNavigateToTask} title={`${parentTask.id} · ${parentTask.title}`} className="group flex max-w-full items-center gap-2 text-left text-[13px] disabled:cursor-default">
		<svg aria-hidden="true" className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
		<span className="shrink-0 font-mono text-xs text-gray-600 dark:text-gray-300">{parentTask.id.replace(/^TASK-/i, "T-")}</span>
		<span className="min-w-0 truncate group-enabled:group-hover:text-gray-900 dark:group-enabled:group-hover:text-gray-100"><TaskDisplayTitle task={parentTask} /></span>
		<EnumBadge fieldKey="status" value={parentTask.status} options={schema.fields.status?.values} dot className="shrink-0" />
	</button> : undefined}
      subtitle={headerMeta}
      maxWidthClass="max-w-[1800px]"
      fullHeight
	  hideCloseButton={viewMode === "edit" || viewMode === "create"}
      disableEscapeClose={viewMode === "edit" || viewMode === "create" || demoting}
      actions={
		<div className="flex flex-nowrap items-center justify-end gap-2">
		  {viewMode === "preview" ? <LanguageToggle /> : null}
          {viewMode === "edit" ? <span className="text-xs font-medium tracking-[0.04em] text-amber-600 dark:text-amber-300">EDITING</span> : null}
          {viewMode === "preview" && !isCreateMode && !isReadOnly ? editButton : null}
          {viewMode === "preview" && (canDemote || (task && onArchive && !isReadOnly)) ? <div className="relative">
			<button type="button" aria-label="More actions" aria-expanded={moreOpen} disabled={demoting} onClick={() => setMoreOpen((open) => !open)} className="rounded-md px-2 py-1 text-lg text-gray-600 hover:bg-gray-100 disabled:opacity-50 dark:text-gray-300 dark:hover:bg-gray-700">⋯</button>
            {moreOpen ? <div className="absolute right-0 top-full z-30 mt-1 flex w-44 flex-col rounded-lg border border-gray-200 bg-white p-1.5 shadow-lg dark:border-gray-600 dark:bg-gray-700 dark:shadow-black/40">
              {canDemote ? <button type="button" onClick={() => { setMoreOpen(false); void handleDemote(); }} className="w-full rounded-md px-2.5 py-2 text-left text-sm text-gray-800 hover:bg-gray-100 dark:text-gray-100 dark:hover:bg-gray-600">Re-draft</button> : null}
              {canDemote && task && onArchive && !isReadOnly ? <div aria-hidden="true" className="my-1 h-px bg-gray-200 dark:bg-gray-600" /> : null}
              {task && onArchive && !isReadOnly ? <button type="button" onClick={() => { setMoreOpen(false); void handleArchive(); }} className="w-full rounded-md px-2.5 py-2 text-left text-sm text-red-600 hover:bg-red-50 dark:text-red-300 dark:hover:bg-gray-600">Archive</button> : null}
            </div> : null}
          </div> : null}
          {(viewMode === "edit" || viewMode === "create") ? (
            <div className="flex items-center gap-2">
	              <button
		                onClick={handleCancelEdit}
		                disabled={demoting}
		                className="inline-flex items-center px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-400 focus:ring-offset-2 dark:focus:ring-offset-gray-900 transition-colors duration-200"
		                title="Cancel"
		              >
                <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
                Cancel
              </button>
	              <button
		                onClick={() => void handleSave()}
		                disabled={saving || demoting}
		                className="inline-flex items-center px-4 py-2 rounded-lg text-sm font-medium text-white bg-blue-600 dark:bg-blue-700 hover:bg-blue-700 dark:hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-400 focus:ring-offset-2 dark:focus:ring-offset-gray-900 transition-colors duration-200 disabled:opacity-50"
		                title="Save"
		              >
                <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                {saving ? "Saving…" : (isCreateMode ? "Create" : snapshotMode ? "Save proposal" : "Save")}
              </button>
            </div>
          ) : null}
        </div>
      }
    >
      {error && (
        <div role="alert" className="mb-3 text-sm text-red-600 dark:text-red-400 lg:mx-8 lg:mb-0 lg:mt-4">{error}</div>
      )}

		<fieldset disabled={demoting} className="contents" aria-busy={demoting}>
      {/* One banner for every read-only task; only the reason differs. */}
      {isReadOnly && (
        <div className="mb-4 lg:mx-8 lg:mb-0 lg:mt-4 flex items-center gap-2 px-4 py-3 bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-700 rounded-lg text-amber-800 dark:text-amber-200">
          <svg className="w-5 h-5 flex-shrink-0 text-amber-600 dark:text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
          </svg>
          <div className="flex-1">
            <span className="font-medium">Read-only:</span>{" "}
            {snapshotMode ? (
              "The original backlog is read-only here. Proposed edits can be saved in a new HTML copy."
            ) : task?.branch ? (
              <>This task exists in the <span className="font-semibold">{task.branch}</span> branch. Switch to that branch to edit it.</>
            ) : (
              "This task is archived."
            )}
          </div>
        </div>
      )}
	  {snapshotMode && onProposeEdit && (
	    <div className="mb-4 lg:mx-8 lg:mb-0 lg:mt-4 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900 dark:border-blue-700 dark:bg-blue-900/30 dark:text-blue-200">Edits stay in this review page until you download a new HTML copy. The main backlog is not changed.</div>
	  )}

      <div className="grid grid-cols-1 gap-8 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-0 2xl:grid-cols-[minmax(0,1fr)_23rem]" onClickCapture={confirmNavigationAwayFromEdits}>
        {/* Main content: on large screens each column scrolls on its own inside the full-height modal. */}
        <div ref={mainColumnRef} className="space-y-7 lg:overflow-y-auto lg:px-8 lg:py-6">
		  {logSectionId ? <TaskUpdates key={`${task?.id ?? "create"}-${logSectionId}`} entries={logEntries} onAppend={isReadOnly || viewMode === "edit" ? undefined : (entry) => handleAppendLog(logSectionId, entry)} onDraftChange={(hasDraft) => setLogDrafts((current) => current[logSectionId] === hasDraft ? current : { ...current, [logSectionId]: hasDraft })} readOnly={isReadOnly || viewMode === "edit"} title={schema.sections[logSectionId]?.title ?? "Updates"} /> : null}
          <SchemaSections
            exclude={[logSectionId, historySectionId].filter((id): id is string => Boolean(id))}
            values={schemaSections}
		    baselineValues={schemaSectionBaseline.sections}
            other={schemaSectionBaseline.other}
            mode={viewMode === "preview" ? "view" : "edit"}
            onChange={(id, value) => setSchemaSections((current) => ({ ...current, [id]: value }))}
			onToggleChecklist={snapshotMode ? undefined : handleToggleChecklist}
			onAddChecklist={snapshotMode ? undefined : handleAddChecklist}
			checklistBusy={checklistBusy}
			readOnly={snapshotMode || isReadOnly}
            onAppendLog={handleAppendLog}
            onLogDraftChange={(id, hasDraft) => setLogDrafts((current) => ({ ...current, [id]: hasDraft }))}
          />
		  {task && <div onClickCapture={confirmNavigationAwayFromEdits}>
		    <TaskRelationshipTree task={task} parent={parentTask} subtasks={subtasks} graph={dependencyGraph} tasks={availableTasks} onNavigate={navigateToRelatedTask} readinessLabel={readinessLabel} />
		  </div>}

        </div>

        {/* Sidebar */}
        <div ref={sideColumnRef} className={`space-y-5 border-t border-gray-200 pt-6 dark:border-gray-700 lg:overflow-y-auto lg:border-l lg:border-t-0 lg:px-5 lg:py-6 ${viewMode === "preview" ? "" : "lg:bg-gray-50 dark:lg:bg-gray-900/30"}`}>
          <SchemaSidebar
            values={schemaFields}
            onChange={(key, value) => {
              setSchemaFields((current) => ({ ...current, [key]: value }));
              setFieldErrors((current) => ({ ...current, [key]: "" }));
            }}
            mode={viewMode === "preview" ? "view" : viewMode}
            readOnly={isReadOnly}
            draft={isOpenDraft}
            errors={fieldErrors}
            availableTasks={localAvailableTasks}
            milestones={milestoneEntities}
            dateFormat={dateFormat}
            overdueFields={task?.overdue}
          />
          {historySectionId ? <TaskHistory entries={historyEntries} /> : null}

        </div>
	      </div>
		</fieldset>
    </Modal>
  );
};

export default TaskDetailsModal;
