import { CheckCircle, ChatCenteredText, Notebook, SkipForward } from "@phosphor-icons/react";
import { useState } from "react";
import { PrimaryButton, SecondaryButton } from "./components";
import { boundaryExamplesFor } from "./scenarios";
import type { AftersalesCaseDefinition, ExperienceScope } from "./types";

export function TeachingWorkspace({
  scenario,
  onConfirm,
  onSkip,
}: {
  readonly scenario: AftersalesCaseDefinition & { readonly id: "t01" | "t05" };
  readonly onConfirm: (scope: ExperienceScope) => void;
  readonly onSkip: () => void;
}) {
  const [selectedLine, setSelectedLine] = useState<number | null>(null);
  const [selectedScope, setSelectedScope] = useState<ExperienceScope | null>(null);
  const selectedOption =
    scenario.teachingOptions?.find(({ scope }) => scope === selectedScope) ?? null;
  const boundaryExamples = selectedOption
    ? boundaryExamplesFor(scenario.id, selectedOption.scope)
    : null;

  return (
    <section className="v04-teaching" aria-labelledby="v04-teaching-case-title">
      <header className="v04-workspace-header">
        <div>
          <p className="v04-kicker">
            <ChatCenteredText size={18} weight="duotone" aria-hidden="true" />
            引导复盘 · {scenario.id === "t01" ? "1/2" : "2/2"}
          </p>
          <h1 id="v04-teaching-case-title">{scenario.customer} · {scenario.title}</h1>
          <p>先指出欧拉哪句话值得修正，再决定她应该记住什么。</p>
        </div>
        <span className="v04-case-status">还未写入经验</span>
      </header>

      <div className="v04-teaching-grid">
        <section className="v04-conversation" aria-label={`${scenario.customer}与欧拉的售后对话`}>
          <ol>
            {scenario.transcript.map((line, index) => (
              <li className={line.speaker === "vera" ? "vera" : "customer"} key={`${line.speaker}-${line.text}`}>
                <span>{line.speaker === "vera" ? "欧拉" : scenario.customer}</span>
                {line.speaker === "vera" ? (
                  <button
                    type="button"
                    aria-pressed={selectedLine === index}
                    aria-label={`选择欧拉这句话：${line.text}`}
                    onClick={() => {
                      setSelectedLine(index);
                      setSelectedScope(null);
                    }}
                  >
                    {line.text}
                  </button>
                ) : (
                  <p>{line.text}</p>
                )}
              </li>
            ))}
          </ol>
        </section>

        <section className="v04-correction" aria-labelledby="v04-correction-title">
          <div className="v04-panel-heading">
            <Notebook size={20} weight="duotone" aria-hidden="true" />
            <div>
              <h2 id="v04-correction-title">欧拉应该怎样记住这次判断？</h2>
              <p>{selectedLine === null ? "先从左侧选中一句欧拉的话。" : "选择一句完整、自然的经验。"}</p>
            </div>
          </div>

          <fieldset className="v04-natural-options" disabled={selectedLine === null}>
            <legend>可写入的经验</legend>
            {scenario.teachingOptions?.map((option) => (
              <label key={option.scope}>
                <input
                  type="radio"
                  name={`experience-${scenario.id}`}
                  value={option.scope}
                  checked={selectedScope === option.scope}
                  onChange={() => setSelectedScope(option.scope)}
                />
                <span>{option.sentence}</span>
              </label>
            ))}
          </fieldset>

          {selectedOption && boundaryExamples ? (
            <section className="v04-experience-preview" aria-label="经验写入预览">
              <p className="v04-preview-label">
                <CheckCircle size={18} weight="fill" aria-hidden="true" />
                小本本将写下
              </p>
              <blockquote>{selectedOption.sentence}</blockquote>
              <dl>
                <div>
                  <dt>欧拉会这样处理</dt>
                  <dd>{boundaryExamples[0]}</dd>
                </div>
                <div>
                  <dt>欧拉会先来问你</dt>
                  <dd>{boundaryExamples[1]}</dd>
                </div>
              </dl>
            </section>
          ) : null}

          <div className="v04-action-row">
            <PrimaryButton
              disabled={!selectedOption}
              onClick={() => selectedOption && onConfirm(selectedOption.scope)}
            >
              <Notebook size={19} weight="bold" aria-hidden="true" />
              写进小本本
            </PrimaryButton>
            <SecondaryButton onClick={onSkip}>
              <SkipForward size={18} weight="bold" aria-hidden="true" />
              这次不记
            </SecondaryButton>
          </div>
        </section>
      </div>
    </section>
  );
}
