import { ArrowSquareOut, X } from "@phosphor-icons/react";
import { useEffect, useMemo, useRef } from "react";
import {
  buildArtifactTemplateDocument,
  type ArtifactTemplateContext,
  type ArtifactTemplateDescriptor,
} from "./artifactTemplates";

export function ArtifactTemplateViewer({
  template,
  context,
  onClose,
}: {
  readonly template: ArtifactTemplateDescriptor;
  readonly context?: ArtifactTemplateContext;
  readonly onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const documentHtml = useMemo(() => buildArtifactTemplateDocument(template, context), [context, template]);

  useEffect(() => {
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div className="v04-modal-layer v06-template-layer">
      <button className="v04-drawer-scrim" type="button" tabIndex={-1} aria-label={`关闭${template.title}`} onClick={onClose} />
      <section className="v06-template-dialog" role="dialog" aria-modal="true" aria-labelledby="v06-template-title">
        <header>
          <div>
            <ArrowSquareOut size={20} weight="duotone" aria-hidden="true" />
            <div><h2 id="v06-template-title">{template.title}</h2><p>{template.description}</p></div>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label={`关闭${template.title}`}>
            <X size={19} weight="bold" aria-hidden="true" />
          </button>
        </header>
        <iframe
          title={template.title}
          srcDoc={documentHtml}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
        />
      </section>
    </div>
  );
}
