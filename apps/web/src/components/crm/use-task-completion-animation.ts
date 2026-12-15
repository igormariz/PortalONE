import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react';
import type { CrmLead } from '@portalone/shared';

export type TaskCompletionPhase =
  | 'idle'
  | 'zoom-in'
  | 'expanding-space'
  | 'entering-next';

type CompletionAnimationState = {
  runId: number;
  phase: TaskCompletionPhase;
  completedActivityId: string | null;
  nextStageActivityId: string | null;
  targetHeight: number | null;
};

const LIST_GAP_PX = 12;
const ZOOM_DURATION_MS = 260;
const ZOOM_STAGGER_MS = 85;
const ZOOM_ELEMENT_COUNT = 3;
const PHASE_ONE_MS = ZOOM_DURATION_MS + ZOOM_STAGGER_MS * (ZOOM_ELEMENT_COUNT - 1) + 10;
const EXPAND_DURATION_MS = 340;
const ENTER_DURATION_MS = 340;
const PHASE_SETTLE_MS = 20;

const INITIAL_STATE: CompletionAnimationState = {
  runId: 0,
  phase: 'idle',
  completedActivityId: null,
  nextStageActivityId: null,
  targetHeight: null,
};

function detectCompletionTransition(previous: CrmLead, next: CrmLead): {
  completedActivityId: string;
  nextStageActivityId: string | null;
} | null {
  const previousById = new Map(
    previous.activities.map((activity) => [activity.id, activity]),
  );
  const transitionedExisting = next.activities.filter((activity) => {
    if (activity.activityType === 'NOTE' || !activity.completedAt) {
      return false;
    }

    const before = previousById.get(activity.id);
    return Boolean(before && !before.completedAt);
  });
  // Em avanços em cascata, o backend pode criar e concluir STAGE_TASKs
  // intermediárias na mesma ação. Se nenhuma atividade já existente tiver
  // mudado para concluída, usamos essas tarefas recém-concluídas como âncora
  // do zoom-in, sem jamais considerar NOTE como conclusão de etapa.
  const newlyCompletedStageTasks = next.activities.filter(
    (activity) =>
      activity.activityType === 'STAGE_TASK' &&
      Boolean(activity.completedAt) &&
      !previousById.has(activity.id),
  );
  const completedCandidates =
    transitionedExisting.length > 0
      ? transitionedExisting
      : newlyCompletedStageTasks;
  const completed =
    completedCandidates.find((activity) => activity.activityType === 'STAGE_TASK') ??
    completedCandidates[0];

  if (!completed) {
    return null;
  }

  const previousIds = new Set(previous.activities.map((activity) => activity.id));
  const openNextStageTasks =
    next.stage.id !== previous.stage.id
      ? next.activities.filter(
          (activity) =>
            activity.activityType === 'STAGE_TASK' &&
            activity.stageId === next.stage.id &&
            !activity.completedAt,
        )
      : [];
  const spawnedNextStage =
    openNextStageTasks.find((activity) => !previousIds.has(activity.id)) ??
    openNextStageTasks[0] ??
    null;

  return {
    completedActivityId: completed.id,
    nextStageActivityId: spawnedNextStage?.id ?? null,
  };
}

export function useTaskCompletionAnimation(options: {
  resetKey: string;
  scrollContainerRef?: RefObject<HTMLElement | null>;
  scrollAnchorRef?: RefObject<HTMLElement | null>;
}) {
  const { resetKey, scrollContainerRef, scrollAnchorRef } = options;
  const [state, setState] = useState<CompletionAnimationState>(INITIAL_STATE);
  const nextWrapperRef = useRef<HTMLDivElement | null>(null);
  const nextCardRef = useRef<HTMLDivElement | null>(null);
  const scrollRafRef = useRef<number | null>(null);

  const cancelScrollRaf = useCallback(() => {
    if (scrollRafRef.current !== null) {
      window.cancelAnimationFrame(scrollRafRef.current);
      scrollRafRef.current = null;
    }
  }, []);

  const reset = useCallback(() => {
    cancelScrollRaf();
    setState((current) => ({
      ...INITIAL_STATE,
      runId: current.runId + 1,
    }));
  }, [cancelScrollRaf]);

  useEffect(() => {
    reset();
  }, [resetKey, reset]);

  useEffect(() => {
    return () => {
      cancelScrollRaf();
    };
  }, [cancelScrollRaf]);

  const startCompletion = useCallback(
    (previous: CrmLead, next: CrmLead): boolean => {
      const transition = detectCompletionTransition(previous, next);

      if (!transition) {
        return false;
      }

      cancelScrollRaf();
      setState((current) => ({
        runId: current.runId + 1,
        phase: 'zoom-in',
        completedActivityId: transition.completedActivityId,
        nextStageActivityId: transition.nextStageActivityId,
        targetHeight: null,
      }));

      if (scrollAnchorRef?.current && scrollContainerRef?.current) {
        scrollRafRef.current = window.requestAnimationFrame(() => {
          scrollRafRef.current = null;
          const container = scrollContainerRef.current;
          const anchor = scrollAnchorRef.current;

          if (!container || !anchor) {
            return;
          }

          const containerRect = container.getBoundingClientRect();
          const anchorRect = anchor.getBoundingClientRect();
          const topOffset = 8;
          const nextScrollTop = Math.max(
            0,
            container.scrollTop + (anchorRect.top - containerRect.top) - topOffset,
          );

          container.scrollTo({ top: nextScrollTop, behavior: 'smooth' });
        });
      }

      return true;
    },
    [cancelScrollRaf, scrollAnchorRef, scrollContainerRef],
  );

  useEffect(() => {
    if (state.phase !== 'zoom-in') return;

    const runId = state.runId;
    const timer = window.setTimeout(() => {
      setState((current) => {
        if (current.runId !== runId || current.phase !== 'zoom-in') {
          return current;
        }

        return {
          ...current,
          phase: current.nextStageActivityId ? 'expanding-space' : 'idle',
          targetHeight: null,
        };
      });
    }, PHASE_ONE_MS);

    return () => window.clearTimeout(timer);
  }, [state.phase, state.runId, state.nextStageActivityId]);

  useEffect(() => {
    if (state.phase !== 'expanding-space' || state.targetHeight !== null) {
      return;
    }

    const runId = state.runId;
    const raf = window.requestAnimationFrame(() => {
      const card = nextCardRef.current;
      const measuredHeight = card
        ? Math.ceil(card.getBoundingClientRect().height || card.scrollHeight)
        : 0;

      setState((current) => {
        if (current.runId !== runId || current.phase !== 'expanding-space') {
          return current;
        }

        return { ...current, targetHeight: measuredHeight };
      });
    });

    return () => window.cancelAnimationFrame(raf);
  }, [state.phase, state.runId, state.targetHeight]);

  useEffect(() => {
    if (state.phase !== 'expanding-space' || state.targetHeight === null) {
      return;
    }

    const runId = state.runId;
    const timer = window.setTimeout(() => {
      setState((current) => {
        if (current.runId !== runId || current.phase !== 'expanding-space') {
          return current;
        }

        return { ...current, phase: 'entering-next' };
      });
    }, EXPAND_DURATION_MS + PHASE_SETTLE_MS);

    return () => window.clearTimeout(timer);
  }, [state.phase, state.runId, state.targetHeight]);

  useEffect(() => {
    if (state.phase !== 'entering-next') return;

    const runId = state.runId;
    const timer = window.setTimeout(() => {
      setState((current) => {
        if (current.runId !== runId || current.phase !== 'entering-next') {
          return current;
        }

        return { ...current, phase: 'idle' };
      });
    }, ENTER_DURATION_MS + PHASE_SETTLE_MS);

    return () => window.clearTimeout(timer);
  }, [state.phase, state.runId]);

  const isZoomingActivity = useCallback(
    (activityId: string) =>
      state.phase === 'zoom-in' && state.completedActivityId === activityId,
    [state.completedActivityId, state.phase],
  );

  const isEnteringNextActivity = useCallback(
    (activityId: string) =>
      state.phase === 'entering-next' &&
      state.nextStageActivityId === activityId,
    [state.nextStageActivityId, state.phase],
  );

  const getActivityWrapperStyle = useCallback(
    (activityId: string, isLast: boolean): CSSProperties => {
      const marginBottom = isLast ? 0 : LIST_GAP_PX;

      if (state.nextStageActivityId !== activityId) {
        return { marginBottom };
      }

      if (state.phase === 'zoom-in') {
        return {
          height: '0px',
          marginBottom: 0,
          overflow: 'hidden',
          transform: 'none',
          transition: 'none',
        };
      }

      if (state.phase === 'expanding-space') {
        const measured = state.targetHeight;
        return {
          height: measured === null ? '0px' : `${measured}px`,
          marginBottom: measured === null ? 0 : marginBottom,
          overflow: 'hidden',
          transform: 'none',
          transition: `height ${EXPAND_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1), margin-bottom ${EXPAND_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`,
        };
      }

      if (state.phase === 'entering-next') {
        return {
          height:
            state.targetHeight === null ? 'auto' : `${state.targetHeight}px`,
          marginBottom,
          overflow: 'visible',
          transform: 'none',
          transition: 'none',
        };
      }

      return {
        height: 'auto',
        marginBottom,
        overflow: 'visible',
        transform: 'none',
        transition: 'none',
      };
    },
    [state.nextStageActivityId, state.phase, state.targetHeight],
  );

  const getActivityCardStyle = useCallback(
    (activityId: string): CSSProperties | undefined => {
      if (state.nextStageActivityId !== activityId) {
        return undefined;
      }

      if (state.phase === 'zoom-in' || state.phase === 'expanding-space') {
        return {
          opacity: 0,
          transform: 'translateY(-18px)',
          transition: 'none',
        };
      }

      if (state.phase === 'entering-next') {
        return {
          opacity: 1,
          transform: 'translateY(0)',
          transition: `opacity ${ENTER_DURATION_MS}ms cubic-bezier(0.16, 1, 0.3, 1), transform ${ENTER_DURATION_MS}ms cubic-bezier(0.16, 1, 0.3, 1)`,
        };
      }

      return {
        opacity: 1,
        transform: 'none',
        transition: 'none',
      };
    },
    [state.nextStageActivityId, state.phase],
  );

  const publicState = useMemo(
    () => ({
      phase: state.phase,
      completedActivityId: state.completedActivityId,
      nextStageActivityId: state.nextStageActivityId,
    }),
    [
      state.completedActivityId,
      state.nextStageActivityId,
      state.phase,
    ],
  );

  return {
    state: publicState,
    startCompletion,
    reset,
    nextWrapperRef,
    nextCardRef,
    isZoomingActivity,
    isEnteringNextActivity,
    getActivityWrapperStyle,
    getActivityCardStyle,
  };
}
