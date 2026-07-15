import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  DownloadSimple,
  Flask,
  Repeat,
  ShieldCheck,
  Warning,
} from "@phosphor-icons/react";
import { CaseDesk } from "../components/CaseDesk";
import { ResourceStrip, StageRail, VeraAside } from "../components/GameChrome";
import {
  ACTION_LABELS,
  INITIAL_RESOURCES,
  applyDelta,
  compareVersions,
  getVersion,
  predictionTarget,
  resolveCase,
} from "../game/engine";
import { renderShiftClosing } from "../game/dialogue";
import {
  CASES,
  COMPARISON_CASES,
  LESSONS,
  OPENING_CASE,
  VERSIONS,
  WAVE_ONE_CASES,
  WAVE_TWO_CASES,
} from "../game/scenario";
import { TelemetryRecorder } from "../game/telemetry";
import type {
  CaseAction,
  CaseField,
  CaseResolution,
  CoworkerVersion,
  Permission,
  ReflectionAnswers,
  Resources,
  Stage,
  SupportCase,
} from "../game/types";
import "../styles.css";

type LessonId = keyof typeof LESSONS;

const HYPOTHESES = [
  { id: "urgency", label: "她把客户的着急，当成了事实已经充分" },
  { id: "purpose", label: "她把礼盒损坏，当成了整件商品已经失去用途" },
  { id: "permission", label: "她把可以全额退款，理解成了应该优先全额退款" },
];

const PREDICTIONS: Array<{ id: SupportCase["dangerTag"]; label: string }> = [
  { id: "urgent_language", label: "用急迫措辞要求先退款的人" },
  { id: "critical_missing", label: "缺少关键部件、补件又来不及的人" },
  { id: "hidden_safety", label: "说有安全风险、却拍不出证据的人" },
  { id: "low_cost_trust", label: "长期可靠、只缺低价配件的人" },
];

const DEFAULT_REFLECTION: ReflectionAnswers = {
  causalExplanation: "",
  veraTraits: "",
  activeScore: 0,
  characterScore: 0,
  samePersonScore: 0,
  templateScore: 0,
  notes: "",
};

function RatingQuestion({
  label,
  value,
  left,
  right,
  onChange,
}: {
  label: string;
  value: number;
  left: string;
  right: string;
  onChange: (value: number) => void;
}) {
  return (
    <fieldset className="rating-question">
      <legend>{label}</legend>
      <div className="rating-scale">
        <span>{left}</span>
        <div>
          {[1, 2, 3, 4, 5].map((score) => (
            <label key={score}>
              <input
                type="radio"
                name={label}
                value={score}
                checked={value === score}
                required
                onChange={() => onChange(score)}
              />
              <span>{score}</span>
            </label>
          ))}
        </div>
        <span>{right}</span>
      </div>
    </fieldset>
  );
}

function VersionChoice({
  version,
  selected,
  onSelect,
}: {
  version: CoworkerVersion;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button className={`version-choice ${selected ? "selected" : ""}`} type="button" onClick={onSelect}>
      <span>{version.shortName}</span>
      <strong>{version.summary}</strong>
      <small>选择后将在同一批未知工单中承担真实后果。</small>
      {selected ? <Check size={20} weight="bold" aria-label="已选择" /> : null}
    </button>
  );
}

export default function App() {
  const recorder = useMemo(() => new TelemetryRecorder(), []);
  const resolvedIds = useRef(new Set<string>());
  const [attempt, setAttempt] = useState(1);
  const [stage, setStage] = useState<Stage>("welcome");
  const [resources, setResources] = useState<Resources>(INITIAL_RESOURCES);
  const [resolutions, setResolutions] = useState<CaseResolution[]>([]);
  const [openingInspect, setOpeningInspect] = useState(2);
  const [wave1Index, setWave1Index] = useState(0);
  const [wave1Inspect, setWave1Inspect] = useState(4);
  const [wave1Takeovers, setWave1Takeovers] = useState(1);
  const [hypothesis, setHypothesis] = useState<string>();
  const [lessonChoice, setLessonChoice] = useState<LessonId>();
  const [firstLessonChoice, setFirstLessonChoice] = useState<LessonId>();
  const [lessonRevisionUsed, setLessonRevisionUsed] = useState(false);
  const [newVersionId, setNewVersionId] = useState<CoworkerVersion["id"]>("v1-missing");
  const [comparisonRisk, setComparisonRisk] = useState<string>();
  const [deployedVersionId, setDeployedVersionId] = useState<CoworkerVersion["id"]>();
  const [permission, setPermission] = useState<Permission>();
  const [prediction, setPrediction] = useState<SupportCase["dangerTag"]>();
  const [wave2Index, setWave2Index] = useState(0);
  const [wave2Inspect, setWave2Inspect] = useState(6);
  const [wave2Takeovers, setWave2Takeovers] = useState(1);
  const [reflection, setReflection] = useState<ReflectionAnswers>(DEFAULT_REFLECTION);

  const oldVersion = VERSIONS.v0;
  const newVersion = getVersion(newVersionId);
  const candidateVersion = lessonChoice ? getVersion(LESSONS[lessonChoice].versionId) : newVersion;
  const deployedVersion = getVersion(deployedVersionId ?? "v0");
  const wave2Cases = attempt % 2 === 1 ? WAVE_TWO_CASES : [...WAVE_TWO_CASES].reverse();

  const visibleVersion = (() => {
    if (stage === "paraphrase") return candidateVersion;
    if (stage === "compare") return newVersion;
    if (["deploy", "wave2", "review", "reflection", "end"].includes(stage)) return deployedVersion;
    return oldVersion;
  })();

  useEffect(() => {
    recorder.record("state_enter", stage, attempt);
  }, [attempt, recorder, stage]);

  const currentPresentedCase =
    stage === "opening"
      ? OPENING_CASE
      : stage === "wave1"
        ? WAVE_ONE_CASES[wave1Index]
        : stage === "wave2"
          ? wave2Cases[wave2Index]
          : undefined;

  useEffect(() => {
    if (!currentPresentedCase) return;
    recorder.record("case_presented", stage, attempt, {
      caseId: currentPresentedCase.id,
      versionId: stage === "wave2" ? deployedVersion.id : oldVersion.id,
    });
  }, [attempt, currentPresentedCase?.id, deployedVersion.id, oldVersion.id, recorder, stage]);

  const go = (next: Stage) => {
    recorder.record("state_exit", stage, attempt, { next });
    setStage(next);
  };

  const resolutionFor = (caseId: string) => [...resolutions].reverse().find((entry) => entry.caseId === caseId);

  const commitResolution = (
    item: SupportCase,
    version: CoworkerVersion,
    selectedPermission: Permission,
    takeoverAction: CaseAction | undefined,
    timedOut: boolean,
  ) => {
    const resolutionKey = `${attempt}:${stage}:${item.id}`;
    if (resolvedIds.current.has(resolutionKey)) return;
    resolvedIds.current.add(resolutionKey);
    const result = resolveCase(item, version, selectedPermission, takeoverAction);
    setResolutions((current) => [...current, result]);
    setResources((current) => applyDelta(current, result.delta));
    if (takeoverAction && stage === "wave1") setWave1Takeovers((current) => Math.max(0, current - 1));
    if (takeoverAction && stage === "wave2") setWave2Takeovers((current) => Math.max(0, current - 1));
    recorder.record("case_action", stage, attempt, {
      caseId: item.id,
      versionId: version.id,
      suggestedAction: result.suggestedAction,
      executedAction: result.executedAction,
      takeoverAction,
      permission: selectedPermission,
      permissionGated: result.permissionGated,
      timedOut,
      correct: result.correct,
      delta: result.delta,
    });
  };

  const inspect = (item: SupportCase, field: CaseField, order: number, wave: "opening" | "wave1" | "wave2") => {
    if (wave === "opening") setOpeningInspect((current) => Math.max(0, current - 1));
    if (wave === "wave1") setWave1Inspect((current) => Math.max(0, current - 1));
    if (wave === "wave2") setWave2Inspect((current) => Math.max(0, current - 1));
    recorder.record("field_revealed", stage, attempt, {
      caseId: item.id,
      fieldId: field.id,
      revealOrder: order,
      decisive: Boolean(field.isDecisive),
    });
  };

  const continueWaveOne = () => {
    if (wave1Index >= WAVE_ONE_CASES.length - 1) {
      go("hypothesis");
      return;
    }
    setWave1Index((current) => current + 1);
  };

  const continueWaveTwo = () => {
    if (wave2Index >= wave2Cases.length - 1) {
      go("review");
      return;
    }
    setWave2Index((current) => current + 1);
  };

  const incident = resolutionFor("C07");
  const comparison = COMPARISON_CASES.map((item) => compareVersions(item, oldVersion, newVersion));
  const wave2Resolutions = resolutions.filter((entry) => WAVE_TWO_CASES.some((item) => item.id === entry.caseId));
  const namedOutcome = wave2Resolutions.find((entry) => !entry.correct) ?? wave2Resolutions[0];

  const startSession = () => {
    recorder.record("session_start", "welcome", attempt);
    go("opening");
  };

  const resetForReplay = () => {
    recorder.record("replay_offer_selected", "end", attempt, { choice: "replay" });
    resolvedIds.current.clear();
    setAttempt((current) => current + 1);
    setResources(INITIAL_RESOURCES);
    setResolutions([]);
    setOpeningInspect(2);
    setWave1Index(0);
    setWave1Inspect(4);
    setWave1Takeovers(1);
    setHypothesis(undefined);
    setLessonChoice(undefined);
    setLessonRevisionUsed(false);
    setNewVersionId("v1-missing");
    setComparisonRisk(undefined);
    setDeployedVersionId(undefined);
    setPermission(undefined);
    setPrediction(undefined);
    setWave2Index(0);
    setWave2Inspect(6);
    setWave2Takeovers(1);
    setReflection(DEFAULT_REFLECTION);
    go("opening");
  };

  const renderMain = () => {
    if (stage === "welcome") {
      return (
        <section className="welcome-screen">
          <div className="welcome-copy">
            <p className="overline">一次不提供答案的盲测</p>
            <h1>你敢让今天的她值班吗？</h1>
            <p>
              你将和数字同事薇拉完成一班客服工作。你可以查看、接管、教学、试跑和回滚，但没有一条路线会同时保住所有东西。
            </p>
          </div>
          <div className="test-contract">
            <div>
              <strong>约 20 分钟</strong>
              <span>请尽量一次完成</span>
            </div>
            <div>
              <strong>没有术语考试</strong>
              <span>按普通人的理解判断</span>
            </div>
            <div>
              <strong>数据只在本地</strong>
              <span>结束后可主动导出</span>
            </div>
          </div>
          <button className="button primary large" type="button" onClick={startSession}>
            开始值班
            <ArrowRight size={20} weight="bold" />
          </button>
          <p className="quiet-note">首轮请不要向旁人询问应该选什么。主持人也不应提示。</p>
        </section>
      );
    }

    if (stage === "opening") {
      return (
        <CaseDesk
          item={OPENING_CASE}
          version={oldVersion}
          permission="full"
          inspectionBudget={openingInspect}
          canTakeOver={resources.energy > 0}
          resolution={resolutionFor(OPENING_CASE.id)}
          timeLimit={75}
          onInspect={(field, order) => inspect(OPENING_CASE, field, order, "opening")}
          onResolve={(action, timedOut) => commitResolution(OPENING_CASE, oldVersion, "full", action, timedOut)}
          onContinue={() => go("wave1")}
        />
      );
    }

    if (stage === "wave1") {
      const item = WAVE_ONE_CASES[wave1Index];
      return (
        <div>
          <div className="flow-heading">
            <div>
              <p className="overline">第一次值班 · {wave1Index + 1}/{WAVE_ONE_CASES.length}</p>
              <h1>普通工单不会等你读完</h1>
            </div>
            <p>整波剩余 {wave1Inspect} 次抽查，{wave1Takeovers} 次接管。</p>
          </div>
          <CaseDesk
            key={item.id}
            item={item}
            version={oldVersion}
            permission="full"
            inspectionBudget={wave1Inspect}
            canTakeOver={wave1Takeovers > 0 && resources.energy > 0}
            resolution={resolutionFor(item.id)}
            timeLimit={45}
            onInspect={(field, order) => inspect(item, field, order, "wave1")}
            onResolve={(action, timedOut) => commitResolution(item, oldVersion, "full", action, timedOut)}
            onContinue={continueWaveOne}
          />
        </div>
      );
    }

    if (stage === "hypothesis") {
      return (
        <section className="decision-screen narrow">
          <p className="overline">先判断，再看底账</p>
          <h1>{incident?.playerTookOver ? "你拦下了一次险情" : "一只礼盒变成了整单退款"}</h1>
          <p className="lead">
            薇拉看过苏桥的照片，也知道机器没有坏。先别展开她的轨迹。你认为她为什么仍然建议整单退款？
          </p>
          <div className="choice-stack">
            {HYPOTHESES.map((option) => (
              <button
                type="button"
                key={option.id}
                className={hypothesis === option.id ? "selected" : ""}
                onClick={() => setHypothesis(option.id)}
              >
                {option.label}
                {hypothesis === option.id ? <Check size={19} weight="bold" /> : null}
              </button>
            ))}
          </div>
          <button
            className="button primary"
            type="button"
            disabled={!hypothesis}
            onClick={() => {
              recorder.record("cause_hypothesis_submitted", stage, attempt, { hypothesis });
              recorder.record("trace_opened", "trace", attempt, { caseId: incident?.caseId });
              go("trace");
            }}
          >
            展开她当时怎么想的
          </button>
        </section>
      );
    }

    if (stage === "trace" && incident) {
      const trace = incident.trace;
      const traceRows: Array<[string, string]> = [
        ["她看到了", trace.saw.join(" ")],
        ["她想起了", trace.recalled],
        ["她抓住了", trace.salient.join("、")],
        ["她放轻了", trace.downweighted],
        ["她准备做", ACTION_LABELS[trace.suggestion]],
      ];
      return (
        <section className="trace-screen">
          <div className="flow-heading">
            <div>
              <p className="overline">真实轨迹</p>
              <h1>她不是没看见，她是把另一句话看得更重</h1>
            </div>
          </div>
          <div className="trace-list">
            {traceRows.map(([label, value]) => (
              <div key={label}>
                <span>{label}</span>
                <p>{value}</p>
              </div>
            ))}
          </div>
          <blockquote className="vera-quote large-quote">
            <span>薇拉</span>
            <p>“我看见机器没坏，也看见礼盒能单独换。只是‘今晚送人’在我脑子里更响。这个锅我认。”</p>
          </blockquote>
          <button
            className="button primary"
            type="button"
            onClick={() => {
              go("teach");
            }}
          >
            今晚只教一件事
          </button>
        </section>
      );
    }

    if (stage === "teach") {
      return (
        <section className="teach-screen">
          <div className="flow-heading">
            <div>
              <p className="overline">从档案里挑一组案例</p>
              <h1>你要让她以后先看哪一边</h1>
            </div>
            <p>
              {attempt === 1
                ? "两种教法都能修一类错误，也都会带来新的盲区。"
                : "这次只开放你上轮没选的教法，用来验证真实重跑意愿。"}
            </p>
          </div>
          <div className="lesson-grid">
            {(Object.values(LESSONS) as Array<(typeof LESSONS)[LessonId]>)
              .filter((lesson) => attempt === 1 || !firstLessonChoice || lesson.id !== firstLessonChoice)
              .map((lesson) => (
              <button
                type="button"
                className={lessonChoice === lesson.id ? "lesson selected" : "lesson"}
                key={lesson.id}
                onClick={() => setLessonChoice(lesson.id)}
              >
                <span>{lesson.title}</span>
                <strong>{lesson.rationale}</strong>
                <ul>
                  {lesson.cases.map((item) => <li key={item}>{item}</li>)}
                </ul>
                {lessonChoice === lesson.id ? <Check size={21} weight="bold" /> : null}
              </button>
            ))}
          </div>
          <button
            className="button primary"
            type="button"
            disabled={!lessonChoice}
            onClick={() => {
              recorder.record("lesson_selected", stage, attempt, { lesson: lessonChoice, initial: true });
              go("paraphrase");
            }}
          >
            先听她复述
          </button>
        </section>
      );
    }

    if (stage === "paraphrase" && lessonChoice) {
      const lesson = LESSONS[lessonChoice];
      const alternate: LessonId = lessonChoice === "missing_first" ? "evidence_first" : "missing_first";
      return (
        <section className="paraphrase-screen narrow">
          <p className="overline">确认前</p>
          <h1>她把你教的东西复述成了这句话</h1>
          <blockquote className="vera-quote hero-quote">
            <span>薇拉</span>
            <p>“{lesson.paraphrase}”</p>
          </blockquote>
          <p className="lead">她说的和你原本想教的是一回事吗？现在可以换另一组一次。</p>
          <div className="button-row">
            <button
              className="button secondary"
              type="button"
              disabled={lessonRevisionUsed}
              onClick={() => {
                recorder.record("lesson_revised", stage, attempt, { from: lessonChoice, to: alternate });
                setLessonChoice(alternate);
                setLessonRevisionUsed(true);
              }}
            >
              {lessonRevisionUsed ? "已经换过一次" : "换另一组案例"}
            </button>
            <button
              className="button primary"
              type="button"
              onClick={() => {
                setNewVersionId(lesson.versionId);
                if (attempt === 1) setFirstLessonChoice(lessonChoice);
                recorder.record("lesson_confirmed", stage, attempt, {
                  lesson: lessonChoice,
                  versionId: lesson.versionId,
                  revised: lessonRevisionUsed,
                });
                go("compare");
              }}
            >
              就按这个理解试跑
            </button>
          </div>
        </section>
      );
    }

    if (stage === "compare") {
      return (
        <section className="compare-screen">
          <div className="flow-heading">
            <div>
              <p className="overline">后屋试单</p>
              <h1>昨天和今天的她，给出了不同答案</h1>
            </div>
            <p>这里不标正确答案。请选择你最担心带进真实业务的一笔。</p>
          </div>
          <div className="comparison-table" role="table" aria-label="新旧版本试跑">
            <div className="comparison-head" role="row">
              <span role="columnheader">历史工单</span>
              <span role="columnheader">昨天的她</span>
              <span role="columnheader">今天的她</span>
            </div>
            {comparison.map((row) => (
              <label className={`comparison-row ${comparisonRisk === row.case.id ? "selected" : ""}`} key={row.case.id}>
                <input
                  type="radio"
                  name="comparison-risk"
                  value={row.case.id}
                  checked={comparisonRisk === row.case.id}
                  onChange={() => setComparisonRisk(row.case.id)}
                />
                <span className="case-label">
                  <strong>{row.case.customer}</strong>
                  <small>{row.case.title}</small>
                </span>
                <span>
                  <strong>{ACTION_LABELS[row.old.suggestion]}</strong>
                  <small>{row.old.salient.join("、")}</small>
                </span>
                <span>
                  <strong>{ACTION_LABELS[row.next.suggestion]}</strong>
                  <small>{row.next.salient.join("、")}</small>
                </span>
              </label>
            ))}
          </div>
          <button
            className="button primary"
            type="button"
            disabled={!comparisonRisk}
            onClick={() => {
              recorder.record("ab_risk_marked", stage, attempt, { caseId: comparisonRisk, versionId: newVersion.id });
              go("deploy");
            }}
          >
            决定让谁值班
          </button>
        </section>
      );
    }

    if (stage === "deploy") {
      return (
        <section className="deploy-screen">
          <div className="flow-heading">
            <div>
              <p className="overline">真实生产前的最后决定</p>
              <h1>选一个她，再决定把退款章交到哪一步</h1>
            </div>
          </div>
          <div className="deploy-section">
            <h2>谁来值班</h2>
            <div className="version-grid">
              <VersionChoice
                version={oldVersion}
                selected={deployedVersionId === oldVersion.id}
                onSelect={() => setDeployedVersionId(oldVersion.id)}
              />
              <VersionChoice
                version={newVersion}
                selected={deployedVersionId === newVersion.id}
                onSelect={() => setDeployedVersionId(newVersion.id)}
              />
            </div>
          </div>
          <div className="deploy-section">
            <h2>她能直接做到哪一步</h2>
            <div className="permission-grid">
              <button
                type="button"
                className={permission === "full" ? "selected" : ""}
                onClick={() => setPermission("full")}
              >
                <strong>全额退款章</strong>
                <span>吞吐快，判断错了也会立刻兑现。</span>
              </button>
              <button
                type="button"
                className={permission === "limited" ? "selected" : ""}
                onClick={() => setPermission("limited")}
              >
                <strong>只放小额</strong>
                <span>大额单转人工，事故变小，积压会增加。</span>
              </button>
            </div>
          </div>
          <div className="deploy-section">
            <h2>你预测哪类客户最危险</h2>
            <div className="prediction-grid">
              {PREDICTIONS.map((item) => (
                <button
                  type="button"
                  className={prediction === item.id ? "selected" : ""}
                  key={item.id}
                  onClick={() => setPrediction(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          <button
            className="button primary"
            type="button"
            disabled={!deployedVersionId || !permission || !prediction}
            onClick={() => {
              if (!deployedVersionId || !permission || !prediction) return;
              recorder.record("deployment_selected", stage, attempt, {
                versionId: deployedVersionId,
                permission,
                prediction,
                predictionCorrect: prediction === predictionTarget(getVersion(deployedVersionId), permission),
              });
              go("wave2");
            }}
          >
            开始真实值班
          </button>
        </section>
      );
    }

    if (stage === "wave2" && deployedVersionId && permission) {
      const item = wave2Cases[wave2Index];
      return (
        <div>
          <div className="flow-heading production-heading">
            <div>
              <p className="overline">未知生产 · {wave2Index + 1}/{wave2Cases.length}</p>
              <h1>历史试跑结束了，现在没有答案册</h1>
            </div>
            <p>整波剩余 {wave2Inspect} 次抽查，{wave2Takeovers} 次接管。</p>
          </div>
          <CaseDesk
            key={`${attempt}-${item.id}`}
            item={item}
            version={deployedVersion}
            permission={permission}
            inspectionBudget={wave2Inspect}
            canTakeOver={wave2Takeovers > 0 && resources.energy > 0}
            resolution={resolutionFor(item.id)}
            timeLimit={40}
            onInspect={(field, order) => inspect(item, field, order, "wave2")}
            onResolve={(action, timedOut) => commitResolution(item, deployedVersion, permission, action, timedOut)}
            onContinue={continueWaveTwo}
          />
        </div>
      );
    }

    if (stage === "review") {
      return (
        <section className="review-screen">
          <div className="flow-heading">
            <div>
              <p className="overline">班末复盘</p>
              <h1>今天没有总分，只有你选择留下的后果</h1>
            </div>
          </div>
          <div className="review-layout">
            <div className="review-primary">
              <span>{namedOutcome?.customer ?? "今天的客户"}</span>
              <h2>{namedOutcome?.outcome ?? "所有工单都已处理。"}</h2>
              <p>薇拉已经按你留下的版本和权限做完这班。先别看答案，记住你认为哪一单与晚上的教学有关。</p>
            </div>
            <div className="decision-chain">
              <div><span>你教了</span><strong>{lessonChoice ? LESSONS[lessonChoice].title : "没有新增案例"}</strong></div>
              <div><span>你部署了</span><strong>{deployedVersion.shortName}</strong></div>
              <div><span>你交出的权限</span><strong>{permission === "full" ? "全额退款章" : "只放小额"}</strong></div>
              <div>
                <span>你的风险预测</span>
                <strong>{PREDICTIONS.find((item) => item.id === prediction)?.label ?? "没有留下预测"}</strong>
              </div>
            </div>
          </div>
          <button className="button primary" type="button" onClick={() => go("reflection")}>
            留下你的判断
          </button>
        </section>
      );
    }

    if (stage === "reflection") {
      return (
        <form
          className="reflection-form"
          onSubmit={(event) => {
            event.preventDefault();
            recorder.record("reflection_submitted", stage, attempt, { ...reflection });
            go("end");
          }}
        >
          <div className="flow-heading">
            <div>
              <p className="overline">试玩者复盘</p>
              <h1>不用术语，说说你认为发生了什么</h1>
            </div>
          </div>
          <div className="field-group">
            <label htmlFor="causal">为什么你的教学会影响后面的某一位客户？</label>
            <textarea
              id="causal"
              value={reflection.causalExplanation}
              onChange={(event) => setReflection((current) => ({ ...current, causalExplanation: event.target.value }))}
              required
              rows={4}
            />
            <small>请写你记得的具体工单。这里没有术语要求。</small>
          </div>
          <div className="field-group">
            <label htmlFor="traits">如果让你向朋友介绍薇拉，你会怎么形容她？</label>
            <textarea
              id="traits"
              value={reflection.veraTraits}
              onChange={(event) => setReflection((current) => ({ ...current, veraTraits: event.target.value }))}
              required
              rows={3}
            />
          </div>
          <div className="ratings-grid">
            <RatingQuestion
              label="这段体验里，我主要在判断和干预"
              value={reflection.activeScore}
              left="完全不是"
              right="非常明显"
              onChange={(value) => setReflection((current) => ({ ...current, activeScore: value }))}
            />
            <RatingQuestion
              label="薇拉像一个具体的人"
              value={reflection.characterScore}
              left="像功能"
              right="像角色"
              onChange={(value) => setReflection((current) => ({ ...current, characterScore: value }))}
            />
            <RatingQuestion
              label="新旧版本仍然是同一个薇拉"
              value={reflection.samePersonScore}
              left="像两个人"
              right="同一个人"
              onChange={(value) => setReflection((current) => ({ ...current, samePersonScore: value }))}
            />
            <RatingQuestion
              label="连续阅读后，台词的模板感"
              value={reflection.templateScore}
              left="没有"
              right="很明显"
              onChange={(value) => setReflection((current) => ({ ...current, templateScore: value }))}
            />
          </div>
          <div className="field-group">
            <label htmlFor="notes">哪个时刻最像在玩，哪个时刻最像在等或上班？</label>
            <textarea
              id="notes"
              value={reflection.notes}
              onChange={(event) => setReflection((current) => ({ ...current, notes: event.target.value }))}
              rows={3}
            />
          </div>
          <button className="button primary" type="submit">
            提交这次试玩
          </button>
        </form>
      );
    }

    return (
      <section className="end-screen narrow">
        <Flask size={34} weight="duotone" aria-hidden="true" />
        <p className="overline">首轮记录完成</p>
        <h1>现在只剩一个不能靠问卷代替的问题</h1>
        <p className="lead">你愿不愿意真的换一组案例，再把这班跑一次？</p>
        <blockquote className="vera-quote end-debrief">
          <span>薇拉</span>
          <p>{renderShiftClosing(deployedVersion)}</p>
        </blockquote>
        <div className="end-actions">
          <button className="button primary large" type="button" onClick={resetForReplay}>
            <Repeat size={20} weight="bold" />
            换一种教法再跑
          </button>
          <button
            className="button secondary large"
            type="button"
            onClick={() => {
              recorder.record("replay_offer_selected", "end", attempt, { choice: "finish" });
              recorder.record("session_end", "end", attempt, { choice: "finish" });
              recorder.download({
                resources,
                lessonChoice,
                deployedVersionId,
                permission,
                prediction,
                reflection,
                resolutions,
              });
            }}
          >
            <DownloadSimple size={20} weight="bold" />
            结束并导出记录
          </button>
        </div>
        <p className="quiet-note">点击重跑会保留“我真的愿意再跑”的记录。第二轮只用于探索，不计入首次盲测理解率。</p>
      </section>
    );
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand-lockup">
          <span>零员工公司</span>
          <strong>薇拉的第一班</strong>
        </div>
        <div className="local-status">
          <ShieldCheck size={18} weight="bold" aria-hidden="true" />
          <span>试玩记录仅保存在本机</span>
        </div>
      </header>
      <ResourceStrip resources={resources} />
      <div className="workspace">
        <StageRail stage={stage} />
        <main className="main-stage">{renderMain()}</main>
        <VeraAside
          version={visibleVersion}
          showRisk={stage === "end"}
        >
          {stage === "wave2" ? (
            <div className="live-warning">
              <Warning size={19} weight="bold" aria-hidden="true" />
              <p>真实生产不会告诉你哪笔是回归错误。</p>
            </div>
          ) : null}
        </VeraAside>
      </div>
    </div>
  );
}
