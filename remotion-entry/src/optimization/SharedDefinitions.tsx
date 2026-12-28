import React, { type ReactNode } from "react";

export type SharedDefinitionKind =
  | "linearGradient"
  | "radialGradient"
  | "filter"
  | "pattern";

export type SharedDefinitionAttribute = string | number | undefined;

export type SharedDefinitionSpec = {
  readonly id: string;
  readonly kind: SharedDefinitionKind;
  readonly props?: Readonly<Record<string, SharedDefinitionAttribute>>;
  readonly children?: ReactNode;
};

export type SharedDefinitionsProps = {
  readonly namespace: string;
  readonly definitions: readonly SharedDefinitionSpec[];
};

const SHARED_DEFINITION_KINDS: readonly SharedDefinitionKind[] = [
  "linearGradient",
  "radialGradient",
  "filter",
  "pattern",
];

const RESERVED_ATTRIBUTES = new Set(["id", "key", "ref"]);

function shortHash(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function sanitizeIdPart(value: string): string {
  const sanitized = value
    .normalize("NFKC")
    .replace(/[^A-Za-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return sanitized.length > 0 ? sanitized : "part";
}

export function sharedNamespace(...parts: readonly (string | number)[]): string {
  if (parts.length === 0) {
    throw new Error("sharedNamespace requires at least one part.");
  }
  const raw = parts.map((part) => String(part)).join("\u0000");
  const slug = sanitizeIdPart(parts.map((part) => String(part)).join("-"));
  return `sdns-${slug}-${shortHash(raw)}`;
}

export function sharedDefinitionId(namespace: string, localId: string): string {
  if (typeof namespace !== "string" || namespace.trim().length === 0) {
    throw new Error("SharedDefinitions namespace must be a non-empty string.");
  }
  if (typeof localId !== "string" || localId.trim().length === 0) {
    throw new Error("SharedDefinitions local id must be a non-empty string.");
  }
  const ns = sanitizeIdPart(namespace);
  const local = sanitizeIdPart(localId);
  return `sd-${ns}-${local}-${shortHash(`${namespace}\u0000${localId}`)}`;
}

export function sharedDefinitionRef(namespace: string, localId: string): string {
  return `url(#${sharedDefinitionId(namespace, localId)})`;
}

export const SharedDefinitions: React.FC<SharedDefinitionsProps> = ({
  namespace,
  definitions,
}) => {
  sharedDefinitionId(namespace, "validate");
  if (!Array.isArray(definitions)) {
    throw new Error("SharedDefinitions definitions must be an array.");
  }
  const seen = new Set<string>();
  const elements = definitions.map((definition) => {
    if (!SHARED_DEFINITION_KINDS.includes(definition.kind)) {
      throw new Error(
        `SharedDefinitions kind "${definition.kind}" is not document-global; keep viewBox/clip-sensitive definitions local.`,
      );
    }
    if (typeof definition.id !== "string" || definition.id.trim().length === 0) {
      throw new Error("SharedDefinitions definition id must be a non-empty string.");
    }
    if (seen.has(definition.id)) {
      throw new Error(`SharedDefinitions duplicate local definition id "${definition.id}".`);
    }
    seen.add(definition.id);
    const attributes: Record<string, SharedDefinitionAttribute> = {};
    const definitionProps = definition.props ?? {};
    for (const key of Object.keys(definitionProps)) {
      if (RESERVED_ATTRIBUTES.has(key)) {
        throw new Error(`SharedDefinitions definition "${definition.id}" may not set "${key}".`);
      }
      attributes[key] = definitionProps[key];
    }
    return React.createElement(
      definition.kind,
      {
        ...attributes,
        key: definition.id,
        id: sharedDefinitionId(namespace, definition.id),
      },
      definition.children,
    );
  });
  return <defs>{elements}</defs>;
};
