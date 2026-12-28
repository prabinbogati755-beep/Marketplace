import { useCallback, useEffect, useMemo, useState } from "react";
import { Eye, EyeOff, MapPin, Trash2, X } from "lucide-react";

import ModelViewer from "./ModelViewer";

const MAX_HOTSPOTS = 20;

function isComplete(hotspots) {
  return hotspots.length > 0 && hotspots.every((hotspot) => hotspot.title.trim());
}

function getPartType(text) {
  const value = String(text || "").toLowerCase();
  if (/\b(cap|lid|cover|closure|spout|top|upper)\b|\b(seal|gasket)\w*/.test(value)) return "top";
  if (/\b(base|bottom|foot|lower)\b/.test(value)) return "base";
  if (/\b(screen|display|panel|camera|lens|button|port|handle|grip|strap|sole|battery|keyboard|sensor|wheel|zipper|pocket)\b/.test(value)) {
    return "named";
  }
  if (/\b(body|shell|material|steel|plastic|glass|vacuum|temperature|heat|cold|bottle|tumbler|container|frame|chassis|casing)\b|\binsulat\w*/.test(value)) {
    return "body";
  }
  return null;
}

function getSummaryTitle(clauses, type) {
  const patterns = {
    top: /\b((?:[\w-]+\s+){0,2}(?:cap|lid|cover|closure|spout|seal|gasket))\b/i,
    body: /\b(body|shell|bottle|tumbler|container|frame|chassis|casing|screen|display|panel|camera|lens|button|port|handle|grip|strap|sole|battery|keyboard|sensor|wheel|zipper|pocket)\b/i,
    base: /\b((?:[\w-]+\s+){0,2}(?:base|bottom|foot))\b/i,
  };
  const pattern = patterns[type];
  if (!pattern) return "";

  const match = clauses.map((clause) => clause.match(pattern)).find(Boolean);
  if (!match) return "";
  const component = match[1].replace(/^(a|an|the|its|this|that|our|my)\s+/i, "").trim();
  const title = /^(bottle|tumbler|container)$/i.test(component)
    ? `${component} body`
    : component;
  return title.charAt(0).toUpperCase() + title.slice(1);
}

function parseSummaryParts(summary) {
  const statements = summary
    .replace(/[.!?](?=\s|$)/g, "$&\n")
    .replace(/[•;]/g, "\n")
    .split(/\n+/)
    .map((statement) => statement.trim())
    .filter(Boolean);

  let activeType = null;
  return statements.map((statement) => {
    const separator = statement.indexOf(":");
    const possibleLabel = separator > 0 ? statement.slice(0, separator).trim() : "";
    const label = getPartType(possibleLabel) ? possibleLabel : "";
    const content = (label ? statement.slice(separator + 1) : statement)
      .trim()
      .replace(/[.!?]+$/, "");
    const detectedType = getPartType(`${label} ${content}`);
    const continuesPreviousPart = /^(?:it|its|they|their|these|which)\b/i.test(content);
    const type = continuesPreviousPart && activeType && (!detectedType || detectedType === "named")
      ? activeType
      : detectedType || activeType;
    if (type) activeType = type;

    return {
      label,
      content,
      type,
    };
  });
}

function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function asSentence(text) {
  const cleanText = text.trim().replace(/[.!?]+$/, "");
  return cleanText ? `${capitalize(cleanText)}.` : "";
}

function removeTitleFromDetail(detail, title, type) {
  const escapedTitle = title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const subject = new RegExp(
    `^(?:(?:the|a|an|this|that|its|our|my)\\s+)?${escapedTitle}\\b[,:]?\\s*`,
    "i"
  );
  const trimmedDetail = detail.trim();
  let withoutSubject = trimmedDetail.replace(subject, "");
  if (withoutSubject === trimmedDetail && type === "body") {
    withoutSubject = trimmedDetail.replace(
      /^(?:(?:the|a|an|this|that|its|our|my)\s+)?(?:[\w-]+\s+){0,3}(?:body|shell|bottle|tumbler|container|frame|chassis|casing)\b[,:]?\s*/i,
      ""
    );
  }
  const cleanDetail = withoutSubject.replace(/^(?:has|features|offers|provides)\s+/i, "Includes ");
  if (cleanDetail.length > 3) return cleanDetail;
  return trimmedDetail.toLowerCase() === title.toLowerCase() ? "" : trimmedDetail;
}

function splitInlineFeatures(detail, title, type) {
  const cue = /\b(?:equipped with|comes with|with|featuring|features|has|includes|including|offers|provides|supports|enables|allows|captures)\b\s*/i;
  const match = cue.exec(detail);
  if (!match) return { description: detail, features: [] };

  const list = detail.slice(match.index + match[0].length);
  const features = list
    .split(/,\s*(?:and\s+)?|\s+and\s+/i)
    .map((feature) => feature.trim().replace(/^(?:a|an|the)\s+/i, ""))
    .filter(Boolean);

  if (!features.length) return { description: detail, features: [] };

  const escapedTitle = title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  let description = detail.slice(0, match.index).trim();
  description = description.replace(
    new RegExp(`^(?:(?:the|a|an|this|that|its|our|my)\\s+)?${escapedTitle}\\b\\s*`, "i"),
    ""
  );
  const componentNouns = {
    top: "cap|lid|cover|closure|spout|seal|gasket",
    body: "body|shell|bottle|tumbler|container|frame|chassis|casing",
    base: "base|bottom|foot",
    named: "screen|display|panel|camera|lens|button|port|handle|grip|strap|sole|battery|keyboard|sensor|wheel|zipper|pocket",
  };
  if (componentNouns[type]) {
    const componentPrefix = new RegExp(
      `^(?:(?:the|a|an|this|that|its|our|my)\\s+)?(?:[\\w-]+\\s+){0,3}(?:${componentNouns[type]})(?:\\s+(?:system|assembly|unit))?\\b\\s*`,
      "i"
    );
    description = description.replace(componentPrefix, "");
  }
  description = description
    .replace(/^(?:is|are|was|were|has|have|features|offers|provides|supports|enables|allows|captures)\s+/i, "")
    .trim();

  return { description, features };
}

function generateHotspots(candidates, summary) {
  const summaryParts = parseSummaryParts(summary);
  const unmatchedParts = summaryParts.filter((part) => !part.type);
  const ys = candidates.map((candidate) => candidate.position.y);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const yRange = maxY - minY || 1;
  const labels = { top: "Upper section", body: "Main body", base: "Lower section" };
  const usedTypes = new Set();

  return candidates.reduce((hotspots, candidate) => {
    const meshTitle = String(candidate.title || "")
      .replace(/\b(mesh|object|node|primitive|cylinder|cube|sphere|plane)(?:[._ -]?\d+)?\b|\b(thermos|bottle)\b/gi, "")
      .replace(/([a-z])(?:[._ -]?\d+)\b/gi, "$1")
      .replace(/\b\d+\b/g, "")
      .replace(/[_-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const yPosition = (candidate.position.y - minY) / yRange;
    const inferredType = getPartType(meshTitle) ||
      (yPosition >= 0.72 ? "top" : yPosition <= 0.28 ? "base" : "body");
    const type = inferredType === "named" ? `named-${meshTitle.toLowerCase()}` : inferredType;
    if (usedTypes.has(type)) return hotspots;
    usedTypes.add(type);

    const matchingParts = summaryParts.filter((part) => {
      if (inferredType === "named") {
        return meshTitle &&
          `${part.label} ${part.content}`.toLowerCase().includes(meshTitle.toLowerCase());
      }
      return part.type === inferredType;
    });
    if (inferredType === "body") {
      matchingParts.push(...unmatchedParts);
    }
    const explicitTitle = capitalize(matchingParts.find((part) => part.label)?.label || "");
    const title = meshTitle || explicitTitle || getSummaryTitle(
      matchingParts.map((part) => part.content),
      inferredType
    ) ||
      labels[inferredType] || "Product component";
    const details = [...new Set(matchingParts.map((part) => part.content))];
    const parsedDetails = details
      .map((detail) => removeTitleFromDetail(detail, title, inferredType))
      .map((detail) => splitInlineFeatures(detail, title, inferredType));
    const descriptions = parsedDetails
      .map((detail) => detail.description)
      .filter(Boolean);
    const inlineFeatures = parsedDetails.flatMap((detail) => detail.features);
    const hasMultipleDescriptions = descriptions.length > 1;
    const features = [
      ...inlineFeatures,
      ...(hasMultipleDescriptions ? descriptions.slice(1, -1) : []),
    ].slice(0, 8);
    hotspots.push({
      ...candidate,
      title,
      subtitle: hasMultipleDescriptions ? capitalize(descriptions[0]) : "",
      description: descriptions.length ? asSentence(descriptions[descriptions.length - 1]) : "",
      features: features.map(capitalize),
    });
    return hotspots;
  }, []).slice(0, MAX_HOTSPOTS);
}

export default function HotspotEditor({
  model3d,
  hotspots = [],
  productSummary = "",
  onSave,
  onClose,
}) {
  useEffect(() => {
    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousBodyOverflow;
    };
  }, []);

  const [drafts, setDrafts] = useState(hotspots);
  const [selectedId, setSelectedId] = useState(hotspots[0]?.id || null);
  const [summary, setSummary] = useState(productSummary);
  const [generatedCandidates, setGeneratedCandidates] = useState(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [movingSelected, setMovingSelected] = useState(false);
  const [error, setError] = useState("");
  const [generationMessage, setGenerationMessage] = useState("");

  const selectedHotspot = useMemo(
    () => drafts.find((hotspot) => hotspot.id === selectedId) || null,
    [drafts, selectedId]
  );

  const updateHotspot = useCallback((id, changes) => {
    setDrafts((current) =>
      current.map((hotspot) =>
        hotspot.id === id ? { ...hotspot, ...changes } : hotspot
      )
    );
  }, []);

  const placeHotspot = useCallback((position) => {
    if (movingSelected && selectedId) {
      updateHotspot(selectedId, { position });
      setMovingSelected(false);
      return;
    }

    if (drafts.length >= MAX_HOTSPOTS) {
      setError(`You can add up to ${MAX_HOTSPOTS} interactive features.`);
      return;
    }

    setError("");
    const hotspot = {
      id: `draft-${Date.now()}-${drafts.length}`,
      position,
      title: `Feature ${drafts.length + 1}`,
      subtitle: "",
      description: "",
      features: [],
    };
    setDrafts((current) => [...current, hotspot]);
    setSelectedId(hotspot.id);
  }, [drafts.length, movingSelected, selectedId, updateHotspot]);

  const handleModelLoaded = useCallback((candidates) => {
    setGeneratedCandidates(candidates);
  }, []);

  const handleSelectHotspot = useCallback((hotspot) => {
    setSelectedId(hotspot.id);
  }, []);

  function generatePoints() {
    if (!generatedCandidates || !summary.trim()) return;
    const generated = generateHotspots(generatedCandidates, summary);
    setDrafts(generated);
    setSelectedId(generated[0]?.id || null);
    setMovingSelected(false);
    setGenerationMessage(
      generated.length
        ? `Generated ${generated.length} clickable points; matched product details to ${generated.filter((hotspot) => hotspot.subtitle || hotspot.description || hotspot.features.length).length}. Review each point before saving.`
        : ""
    );
    setError(
      generated.length === 0
        ? "No suitable model parts were found. Click the model to place points manually."
        : ""
    );
  }

  function removeHotspot(id) {
    const remaining = drafts.filter((hotspot) => hotspot.id !== id);
    setDrafts(remaining);
    if (selectedId === id) setSelectedId(remaining[0]?.id || null);
    setMovingSelected(false);
  }

  function save() {
    if (!isComplete(drafts)) {
      setError("Add at least one hotspot and give each one a title.");
      return;
    }
    onSave(drafts);
  }

  return (
    <div
      className="portal-dialog-backdrop fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-5"
      role="presentation"
      onClick={onClose}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="hotspot-editor-title"
        className="portal-dialog-panel flex h-[min(760px,94vh)] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 id="hotspot-editor-title" className="text-xl font-semibold text-slate-900">
              Review generated 3D points
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Review the GLB analysis, adjust the pins, and add accurate feature details.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-slate-900 px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-900"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={save}
              disabled={!isComplete(drafts)}
              className="rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              Save changes
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close 3D editor"
              className="rounded-full p-2 text-slate-500 transition hover:bg-slate-100"
            >
              <X size={18} />
            </button>
          </div>
        </header>

        <div className="grid min-h-0 flex-1 grid-rows-[minmax(180px,42%)_minmax(0,1fr)] lg:grid-cols-[minmax(0,1.1fr)_minmax(420px,0.9fr)] lg:grid-rows-1">
          <div className="relative min-h-0 bg-slate-950">
            <ModelViewer
              model3d={model3d}
              hotspots={drafts}
              editable={!previewMode}
              onPlaceHotspot={placeHotspot}
              onSelectHotspot={handleSelectHotspot}
              onModelLoaded={handleModelLoaded}
              className="absolute inset-0"
            />
            {!previewMode && (
              <p className="pointer-events-none absolute bottom-4 left-4 z-10 rounded-full bg-white/90 px-4 py-2 text-xs font-medium text-slate-800 shadow">
                {movingSelected ? "Click the model to move this pin" : "Click the model to add a pin"}
              </p>
            )}
          </div>

          <aside className="modal-scroll flex min-h-0 flex-col overflow-y-auto border-t border-slate-200 p-4 lg:border-l lg:border-t-0">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Clickable points ({drafts.length}/{MAX_HOTSPOTS})
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewMode((current) => !current)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  {previewMode ? <EyeOff size={14} /> : <Eye size={14} />}
                  {previewMode ? "Edit" : "Preview"}
                </button>
              </div>
            </div>
            {!previewMode && (
              <p className="mt-2 text-xs leading-5 text-slate-500">
                Paste a regular product description. The generator matches likely parts and separates list-like details into feature points; review the suggestions before saving.
              </p>
            )}

            {previewMode ? (
              <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm leading-6 text-slate-600">
                Select a point on the model to preview its shopper-facing details.
              </p>
            ) : (
              <>
                <div className="mt-3">
                  <label className="block text-xs font-semibold text-slate-700">
                    Brief product summary
                  </label>
                  <textarea
                    rows={3}
                    value={summary}
                    maxLength={1200}
                    onChange={(event) => {
                      const nextSummary = event.target.value;
                      setSummary(nextSummary);
                      setError("");
                      setGenerationMessage("");
                    }}
                    placeholder="This insulated stainless-steel bottle keeps drinks cold for hours. Its screw-on lid has a textured grip and a leak-proof seal. The rounded base keeps it stable and protects surfaces from scratches."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={generatePoints}
                    disabled={generatedCandidates === null || !summary.trim()}
                    className="mt-2 w-full rounded-full bg-slate-900 px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {generatedCandidates === null ? "Analyzing GLB..." : "Generate clickable points"}
                  </button>
                  {generationMessage && (
                    <p role="status" className="mt-2 text-xs leading-5 text-emerald-700">
                      {generationMessage}
                    </p>
                  )}
                </div>
                <div className="mt-3 space-y-2">
                  {drafts.map((hotspot, index) => (
                    <div
                      key={hotspot.id}
                      className={`flex items-center gap-2 rounded-xl border p-2 ${
                        hotspot.id === selectedId
                          ? "border-slate-900 bg-slate-50"
                          : "border-slate-200"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedId(hotspot.id)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
                          {index + 1}
                        </span>
                        <span className="truncate text-sm font-medium text-slate-800">
                          {hotspot.title || "Untitled feature"}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => removeHotspot(hotspot.id)}
                        aria-label={`Remove ${hotspot.title || `feature ${index + 1}`}`}
                        className="rounded-full p-1.5 text-slate-500 transition hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                </div>

                {selectedHotspot ? (
                  <div className="mt-5 space-y-3">
                    <button
                      type="button"
                      onClick={() => setMovingSelected(true)}
                      className="rounded-full border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                    >
                      Move selected point
                    </button>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Feature title
                      </label>
                      <input
                        value={selectedHotspot.title}
                        maxLength={100}
                        onChange={(event) =>
                          updateHotspot(selectedHotspot.id, { title: event.target.value })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Short subtitle
                      </label>
                      <input
                        value={selectedHotspot.subtitle}
                        maxLength={160}
                        onChange={(event) =>
                          updateHotspot(selectedHotspot.id, { subtitle: event.target.value })
                        }
                        placeholder="Optional"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Description
                      </label>
                      <textarea
                        rows={4}
                        value={selectedHotspot.description}
                        maxLength={2000}
                        onChange={(event) =>
                          updateHotspot(selectedHotspot.id, { description: event.target.value })
                        }
                        placeholder="Describe this part of the product..."
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Feature points
                      </label>
                      <textarea
                        rows={3}
                        value={selectedHotspot.features.join("\n")}
                        onChange={(event) =>
                          updateHotspot(selectedHotspot.id, {
                            features: event.target.value
                              .split("\n")
                              .map((feature) => feature.trim().slice(0, 200))
                              .filter(Boolean)
                              .slice(0, 8),
                          })
                        }
                        placeholder={"One point per line\nExample: 120 Hz refresh rate"}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="mt-5 rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-600">
                    <MapPin size={18} className="mb-2 text-slate-800" />
                    Click the model to add a numbered pin, then add its details here. GLB mesh names provide labels, not product claims.
                  </div>
                )}
              </>
            )}

            {error && (
              <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </p>
            )}

            <p className="mt-3 text-xs leading-5 text-slate-500">
              Changes stay unpublished until you choose “Mark Ready &amp; Publish”.
            </p>
          </aside>
        </div>
      </section>
    </div>
  );
}
