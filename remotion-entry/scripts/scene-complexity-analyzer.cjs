#!/usr/bin/env node
'use strict';

/**
 * Stage 7.4.2 Phase 0 — offline SceneComplexityAnalyzer.
 *
 * Static source inspection only. Reports are static indicators and optimization
 * candidates, never measured performance bottlenecks. No thresholds or render
 * gates are applied.
 */

const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const SCHEMA_VERSION = 1;
const EVIDENCE_CLASS = 'static-source-indicator';
const EVIDENCE_NOTE =
  'Static source indicators only (filters, patterns, mappings, component signals). ' +
  'These are candidates for measurement, not measured performance bottlenecks. ' +
  'No timing, rendering, or pass/fail threshold was applied.';
const DEFAULT_VIEWPORT = { width: 1080, height: 1920 };
const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.jsx']);
const SKIP_DIRECTORIES = new Set([
  'node_modules',
  '.git',
  '.cache',
  '.remotion',
  'deliverables',
  'review',
  'session-analysis',
  'public',
  '.venv',
  '__pycache__',
]);
const SVG_TAGS = new Set([
  'svg', 'g', 'rect', 'circle', 'ellipse', 'line', 'polygon', 'polyline', 'path',
  'text', 'tspan', 'defs', 'linearGradient', 'radialGradient', 'stop', 'clipPath',
  'mask', 'pattern', 'filter', 'symbol', 'marker', 'use', 'image', 'foreignObject',
]);
const DEFINITION_TAGS = new Set([
  'linearGradient', 'radialGradient', 'filter', 'pattern', 'clipPath', 'mask',
  'symbol', 'marker',
]);
const FILTER_PRIMITIVE_TAGS = new Set(['feTurbulence', 'feDropShadow', 'feGaussianBlur']);
const DYNAMIC_TOKENS = new Set([
  'frame', 'useCurrentFrame', 'useVideoConfig', 'interpolate', 'spring', 'progress',
  'currentFrame', 'localFrame', 'fps', 'time', 'seconds', 'timeInFrames', 'beat', 'drift',
]);
const SEEDED_HELPERS = new Set(['seededValue', 'hash', 'hashString', 'rand']);
const URL_REF_ATTRS = ['fill', 'stroke', 'clipPath', 'mask'];
const FILTER_ATTR_RE = /url\(\s*#([^)\s]+)\s*\)/g;

function toPosix(filePath) {
  return filePath.split(path.sep).join('/');
}

function relativeRef(root, file, sourceFile, node) {
  const position = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
  return {
    file: toPosix(path.relative(root, file)),
    line: position.line + 1,
    column: position.character + 1,
  };
}

function isSourceFile(filePath) {
  const base = path.basename(filePath);
  if (base.startsWith('.') || base.endsWith('.d.ts')) return false;
  if (base.includes('.test.') || base.includes('.spec.')) return false;
  return SOURCE_EXTENSIONS.has(path.extname(filePath));
}

function collectSourceFiles(directory) {
  const results = [];
  if (!fs.existsSync(directory)) return results;
  if (fs.statSync(directory).isFile()) {
    return isSourceFile(directory) ? [directory] : [];
  }
  const entries = fs.readdirSync(directory, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRECTORIES.has(entry.name)) results.push(...collectSourceFiles(fullPath));
    } else if (entry.isFile() && isSourceFile(fullPath)) {
      results.push(fullPath);
    }
  }
  return results;
}

function discoverTargets(root) {
  const targets = [];
  const entrySource = path.join(root, 'remotion-entry', 'src');
  if (fs.existsSync(entrySource)) {
    const dirs = fs
      .readdirSync(entrySource, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && entry.name !== 'optimization')
      .sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of dirs) {
      const targetPath = path.join(entrySource, entry.name);
      if (collectSourceFiles(targetPath).length > 0) {
        targets.push({ name: entry.name, path: targetPath });
      }
    }
  }
  const productionsRoot = path.join(root, 'productions');
  if (fs.existsSync(productionsRoot)) {
    const dirs = fs
      .readdirSync(productionsRoot, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of dirs) {
      const targetPath = path.join(productionsRoot, entry.name);
      const directSources = fs
        .readdirSync(targetPath, { withFileTypes: true })
        .filter((child) => child.isFile() && isSourceFile(child.name));
      if (directSources.length > 0) targets.push({ name: `production:${entry.name}`, path: targetPath });
    }
  }
  return targets;
}

function getTagName(nameNode, sourceFile) {
  if (!nameNode) return null;
  if (ts.isIdentifier(nameNode)) return nameNode.text;
  return nameNode.getText(sourceFile).replace(/\s+/g, '');
}

function findAttr(openingNode, name, sourceFile) {
  for (const attribute of openingNode.attributes.properties) {
    if (ts.isJsxAttribute(attribute) && attribute.name.getText(sourceFile) === name) return attribute;
  }
  return null;
}

function staticExprValue(expression, constants) {
  if (!expression) return undefined;
  if (ts.isStringLiteral(expression) || ts.isNoSubstitutionTemplateLiteral(expression)) {
    return expression.text;
  }
  if (ts.isNumericLiteral(expression)) return Number(expression.text);
  if (
    ts.isPrefixUnaryExpression(expression) &&
    expression.operator === ts.SyntaxKind.MinusToken &&
    ts.isNumericLiteral(expression.operand)
  ) {
    return -Number(expression.operand.text);
  }
  if (ts.isIdentifier(expression) && constants && constants.has(expression.text)) {
    const value = constants.get(expression.text);
    if (value !== null) return value;
  }
  return undefined;
}

function staticAttrValue(attribute, constants) {
  if (!attribute || !attribute.initializer) return undefined;
  if (ts.isStringLiteral(attribute.initializer)) return attribute.initializer.text;
  if (ts.isJsxExpression(attribute.initializer) && attribute.initializer.expression) {
    return staticExprValue(attribute.initializer.expression, constants);
  }
  return undefined;
}

function textFromExpression(expression, constants) {
  if (!expression) return { text: null, dynamic: false };
  if (ts.isStringLiteral(expression) || ts.isNoSubstitutionTemplateLiteral(expression)) {
    return { text: expression.text, dynamic: false };
  }
  if (ts.isTemplateExpression(expression)) {
    let text = expression.head.text;
    let dynamic = false;
    for (const span of expression.templateSpans) {
      const value = staticExprValue(span.expression, constants);
      if (value === undefined) {
        text += '\u0000';
        dynamic = true;
      } else {
        text += String(value);
      }
      text += span.literal.text;
    }
    return { text, dynamic };
  }
  if (ts.isIdentifier(expression) && constants && constants.has(expression.text)) {
    const value = constants.get(expression.text);
    if (value !== null) return { text: String(value), dynamic: false };
  }
  if (ts.isParenthesizedExpression(expression)) return textFromExpression(expression.expression, constants);
  if (ts.isConditionalExpression(expression)) {
    const first = textFromExpression(expression.whenTrue, constants);
    const second = textFromExpression(expression.whenFalse, constants);
    return {
      text: first.text !== null ? first.text : second.text,
      dynamic: first.dynamic || second.dynamic || first.text !== second.text,
    };
  }
  return { text: null, dynamic: false };
}

function extractAttributeReferences(attribute, constants) {
  const result = { ids: [], dynamic: false, text: null };
  if (!attribute || !attribute.initializer) return result;

  const addTextReferences = (text) => {
    if (typeof text !== 'string') return;
    FILTER_ATTR_RE.lastIndex = 0;
    let match = FILTER_ATTR_RE.exec(text);
    while (match !== null) {
      if (match[1].includes('\u0000')) result.dynamic = true;
      else result.ids.push(match[1]);
      match = FILTER_ATTR_RE.exec(text);
    }
    if (text.includes('url(#') && text.includes('\u0000')) result.dynamic = true;
  };

  const collect = (expression) => {
    if (!expression) return;
    if (ts.isParenthesizedExpression(expression)) {
      collect(expression.expression);
      return;
    }
    if (ts.isConditionalExpression(expression)) {
      collect(expression.whenTrue);
      collect(expression.whenFalse);
      return;
    }
    if (
      ts.isBinaryExpression(expression) &&
      (expression.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken ||
        expression.operatorToken.kind === ts.SyntaxKind.BarBarToken ||
        expression.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken)
    ) {
      collect(expression.left);
      collect(expression.right);
      return;
    }
    if (ts.isCallExpression(expression)) {
      const callee = expression.expression;
      const firstArg = expression.arguments[0];
      if (
        ts.isIdentifier(callee) &&
        (callee.text === 'u' || callee.text === 'url') &&
        firstArg &&
        (ts.isStringLiteral(firstArg) || ts.isNoSubstitutionTemplateLiteral(firstArg))
      ) {
        result.ids.push(firstArg.text);
        if (result.text === null || result.text.length === 0) result.text = `url(#${firstArg.text})`;
        return;
      }
    }
    const textResult = textFromExpression(expression, constants);
    if (textResult.text !== null) {
      if (result.text === null) result.text = textResult.text;
      addTextReferences(textResult.text);
    }
    if (textResult.dynamic) result.dynamic = true;
  };

  if (ts.isStringLiteral(attribute.initializer)) {
    result.text = attribute.initializer.text;
    addTextReferences(result.text);
    return result;
  }
  if (ts.isJsxExpression(attribute.initializer) && attribute.initializer.expression) {
    collect(attribute.initializer.expression);
  }
  return result;
}

function cssFilterKind(text) {
  if (!text) return null;
  if (/\bblur\s*\(/i.test(text)) return 'blur';
  if (/\bdrop-shadow\s*\(/i.test(text)) return 'drop-shadow';
  if (/\b(grayscale|brightness|contrast|saturate|sepia|hue-rotate|opacity)\s*\(/i.test(text)) {
    return 'css-filter';
  }
  return null;
}

function dimensionValue(attribute, constants) {
  const value = staticAttrValue(attribute, constants);
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d+(\.\d+)?%$/.test(trimmed)) return trimmed;
    if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  }
  return undefined;
}

function fullFrameStatus(openingNode, sourceFile, constants, viewport) {
  const width = dimensionValue(findAttr(openingNode, 'width', sourceFile), constants);
  const height = dimensionValue(findAttr(openingNode, 'height', sourceFile), constants);
  let fullFrame = false;
  if (width === '100%' && height === '100%') fullFrame = true;
  else if (typeof width === 'number' && typeof height === 'number') {
    fullFrame = width >= viewport.width * 0.99 && height >= viewport.height * 0.99;
  }
  return {
    fullFrame,
    width: width === undefined ? null : width,
    height: height === undefined ? null : height,
  };
}

function collectConstants(sourceFiles) {
  const values = new Map();
  const ambiguous = new Set();
  for (const { sourceFile } of sourceFiles) {
    for (const statement of sourceFile.statements) {
      if (!ts.isVariableStatement(statement)) continue;
      for (const declaration of statement.declarationList.declarations) {
        if (!ts.isIdentifier(declaration.name) || !declaration.initializer) continue;
        const value = staticExprValue(declaration.initializer, values);
        if (value === undefined) continue;
        const name = declaration.name.text;
        if (ambiguous.has(name)) continue;
        if (values.has(name) && values.get(name) !== value) {
          values.delete(name);
          ambiguous.add(name);
        } else values.set(name, value);
      }
    }
  }
  return values;
}

function collectBindingNames(name, target) {
  if (!name) return;
  if (ts.isIdentifier(name)) {
    target.add(name.text);
    return;
  }
  if (ts.isObjectBindingPattern(name) || ts.isArrayBindingPattern(name)) {
    for (const element of name.elements) {
      if (ts.isBindingElement(element)) collectBindingNames(element.name, target);
    }
  }
}

function nodeHasJsx(node) {
  let found = false;
  const visit = (child) => {
    if (found || !child) return;
    if (ts.isJsxElement(child) || ts.isJsxSelfClosingElement(child) || ts.isJsxFragment(child)) {
      found = true;
      return;
    }
    ts.forEachChild(child, visit);
  };
  visit(node);
  return found;
}

function collectDynamicSignals(body, parameterNames, sourceFile, file, root) {
  const tokens = new Set(DYNAMIC_TOKENS);
  if (parameterNames.has('f')) tokens.add('f');
  const counts = new Map();
  const visit = (node) => {
    if (!node || ts.isTypeNode(node)) return;
    if (ts.isIdentifier(node)) {
      const parent = node.parent;
      const isPropertyName =
        parent &&
        ((ts.isPropertyAssignment(parent) && parent.name === node) ||
          (ts.isPropertyAccessExpression(parent) && parent.name === node) ||
          (ts.isBindingElement(parent) && parent.propertyName === node));
      if (!isPropertyName && tokens.has(node.text)) {
        const existing = counts.get(node.text);
        if (existing) existing.count += 1;
        else {
          counts.set(node.text, {
            name: node.text,
            ...relativeRef(root, file, sourceFile, node),
            count: 1,
          });
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(body);
  return Array.from(counts.values()).sort((a, b) => a.line - b.line || a.name.localeCompare(b.name));
}

function collectComponents({ file, sourceFile, root }) {
  const components = [];
  const addComponent = (nameNode, functionNode) => {
    if (!nameNode || !functionNode || !functionNode.body) return;
    const name = nameNode.text;
    if (!/^[A-Z]/.test(name)) return;
    const parameterNames = new Set();
    for (const parameter of functionNode.parameters || []) collectBindingNames(parameter.name, parameterNames);
    const hasJsx = nodeHasJsx(functionNode.body);
    const dynamicSignals = collectDynamicSignals(functionNode.body, parameterNames, sourceFile, file, root);
    const start = nameNode.getStart(sourceFile);
    const position = sourceFile.getLineAndCharacterOfPosition(start);
    components.push({
      name,
      file: toPosix(path.relative(root, file)),
      line: position.line + 1,
      column: position.character + 1,
      hasJsx,
      classification: !hasJsx ? 'helper' : dynamicSignals.length > 0 ? 'animated-indicator' : 'static-candidate',
      dynamicSignals,
      rangeStart: functionNode.getStart(sourceFile),
      rangeEnd: functionNode.end,
    });
  };
  for (const statement of sourceFile.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name) {
      addComponent(statement.name, statement);
    } else if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        if (!ts.isIdentifier(declaration.name) || !declaration.initializer) continue;
        if (ts.isArrowFunction(declaration.initializer) || ts.isFunctionExpression(declaration.initializer)) {
          addComponent(declaration.name, declaration.initializer);
        }
      }
    }
  }
  components.sort((a, b) => a.rangeStart - b.rangeStart);
  return components;
}

function findComponentAt(components, position) {
  let match = null;
  for (const component of components) {
    if (position < component.rangeStart || position > component.rangeEnd) continue;
    if (!match || component.rangeEnd - component.rangeStart < match.rangeEnd - match.rangeStart) match = component;
  }
  return match ? match.name : null;
}

function collectDescendantTags(node, result) {
  if (!node) return;
  if (ts.isJsxSelfClosingElement(node)) result.push(`<${node.tagName.getText()}>`);
  else if (ts.isJsxElement(node)) result.push(`<${node.openingElement.tagName.getText()}>`);
  ts.forEachChild(node, (child) => collectDescendantTags(child, result));
}

function percentRatio(raw) {
  if (typeof raw !== 'string') return null;
  const match = /^(-?\d+(?:\.\d+)?)%$/.exec(raw.trim());
  if (!match) return null;
  return Number(match[1]) / 100;
}

function analyzeFile(parsed, collections, components) {
  const { file, sourceFile, root, constants, viewport } = parsed;
  const cssSeen = new WeakSet();
  const svgElementsByComponent = new Map();
  let svgCount = 0;

  const recordRef = (node, extra) => ({ ...relativeRef(root, file, sourceFile, node), ...extra });
  const bumpSvg = (componentName) => {
    svgCount += 1;
    if (componentName) {
      svgElementsByComponent.set(componentName, (svgElementsByComponent.get(componentName) || 0) + 1);
    }
  };

  const handleCall = (node) => {
    if (!ts.isCallExpression(node)) return;
    const component = findComponentAt(components, node.getStart(sourceFile));
    const base = recordRef(node, { component, scope: component ? 'component' : 'module' });
    const expression = node.expression;
    if (ts.isPropertyAccessExpression(expression)) {
      const owner = expression.expression;
      const method = expression.name.text;
      if (ts.isIdentifier(owner) && owner.text === 'Array' && method === 'from') {
        collections.mappedElements.push({ ...base, kind: 'Array.from' });
        collections.potentialRepeatedComputations.push({ ...base, kind: 'array-from' });
        return;
      }
      if (method === 'map') {
        collections.mappedElements.push({ ...base, kind: 'map' });
        collections.potentialRepeatedComputations.push({ ...base, kind: 'map-call' });
        return;
      }
      if (ts.isIdentifier(owner) && owner.text === 'Math') {
        collections.potentialRepeatedComputations.push({ ...base, kind: 'math-call', name: method });
        return;
      }
    }
    if (ts.isIdentifier(expression)) {
      if (expression.text === 'seq') {
        collections.mappedElements.push({ ...base, kind: 'repeat-helper', name: 'seq' });
        collections.potentialRepeatedComputations.push({ ...base, kind: 'repeat-helper', name: 'seq' });
      } else if (SEEDED_HELPERS.has(expression.text)) {
        collections.potentialRepeatedComputations.push({ ...base, kind: 'seeded-call', name: expression.text });
      }
    }
  };

  const handleStyleObject = (node) => {
    if (!ts.isObjectLiteralExpression(node)) return;
    for (const property of node.properties) {
      if (!ts.isPropertyAssignment(property)) continue;
      const propertyName = property.name.getText(sourceFile).replace(/['"]/g, '');
      if (propertyName !== 'filter' && propertyName !== 'WebkitFilter') continue;
      if (cssSeen.has(property)) continue;
      cssSeen.add(property);
      const textResult = textFromExpression(property.initializer, constants);
      const kind = cssFilterKind(textResult.text);
      if (!kind) continue;
      const component = findComponentAt(components, property.getStart(sourceFile));
      collections.cssFilterExpressions.push(
        recordRef(property, { component, kind, dynamic: textResult.dynamic, expression: textResult.text }),
      );
    }
  };

  const handleElement = (elementNode, openingNode, children, inDefs, activeFilter) => {
    const tag = getTagName(openingNode.tagName, sourceFile);
    if (!tag) return;
    const componentName = findComponentAt(components, elementNode.getStart(sourceFile));
    if (SVG_TAGS.has(tag) || tag.startsWith('fe')) bumpSvg(componentName);
    const attrs = new Map();
    for (const attribute of openingNode.attributes.properties) {
      if (ts.isJsxAttribute(attribute)) attrs.set(attribute.name.getText(sourceFile), attribute);
    }
    const location = recordRef(elementNode, { component: componentName });
    const fullFrame = fullFrameStatus(openingNode, sourceFile, constants, viewport);
    const idAttr = attrs.get('id');
    const staticId = idAttr ? staticAttrValue(idAttr, constants) : undefined;
    const id = typeof staticId === 'string' && staticId.length > 0 ? staticId : null;

    if (DEFINITION_TAGS.has(tag) || (inDefs && id !== null)) {
      collections.definitionIds.push({ ...location, id: id || '<dynamic>', kind: tag, insideDefs: inDefs });
    }

    if (tag === 'filter') {
      const descendantTags = [];
      for (const child of children) collectDescendantTags(child, descendantTags);
      const primitiveSet = new Set(
        descendantTags
          .map((entry) => entry.replace(/^<|>$/g, ''))
          .filter((entry) => FILTER_PRIMITIVE_TAGS.has(entry)),
      );
      const idLower = (id || '').toLowerCase();
      const categories = [];
      if (primitiveSet.has('feTurbulence')) categories.push('turbulence');
      if (primitiveSet.has('feDropShadow') || idLower.includes('shadow')) categories.push('shadow');
      if (idLower.includes('glow')) categories.push('glow');
      if (primitiveSet.has('feGaussianBlur') || idLower.includes('blur')) categories.push('blur');
      const x = attrs.has('x') ? staticAttrValue(attrs.get('x'), constants) : undefined;
      const y = attrs.has('y') ? staticAttrValue(attrs.get('y'), constants) : undefined;
      const width = attrs.has('width') ? staticAttrValue(attrs.get('width'), constants) : undefined;
      const height = attrs.has('height') ? staticAttrValue(attrs.get('height'), constants) : undefined;
      const widthRatio = percentRatio(width);
      const heightRatio = percentRatio(height);
      collections.filterDefinitions.push({
        ...location,
        id: id || '<dynamic>',
        region: {
          x: x === undefined ? null : x,
          y: y === undefined ? null : y,
          width: width === undefined ? null : width,
          height: height === undefined ? null : height,
        },
        regionAreaMultiplier:
          widthRatio !== null && heightRatio !== null ? Number((widthRatio * heightRatio).toFixed(4)) : null,
        primitives: Array.from(primitiveSet).sort(),
        categories,
      });
    }

    if (tag === 'pattern') {
      collections.patternDefinitions.push({
        ...location,
        id: id || '<dynamic>',
        width: attrs.has('width') ? staticAttrValue(attrs.get('width'), constants) : undefined,
        height: attrs.has('height') ? staticAttrValue(attrs.get('height'), constants) : undefined,
        patternUnits: attrs.has('patternUnits') ? staticAttrValue(attrs.get('patternUnits'), constants) : undefined,
      });
    }

    if (tag === 'feTurbulence') {
      collections.turbulencePrimitives.push({
        ...location,
        filterId: activeFilter ? activeFilter.id : null,
        baseFrequency: attrs.has('baseFrequency') ? staticAttrValue(attrs.get('baseFrequency'), constants) : undefined,
        numOctaves: attrs.has('numOctaves') ? staticAttrValue(attrs.get('numOctaves'), constants) : undefined,
        seed: attrs.has('seed') ? staticAttrValue(attrs.get('seed'), constants) : undefined,
      });
    }

    const filterAttr = attrs.get('filter');
    if (filterAttr) {
      const extracted = extractAttributeReferences(filterAttr, constants);
      for (const refId of extracted.ids) {
        collections.filterReferences.push({
          ...location,
          id: refId,
          element: tag,
          fullFrame: fullFrame.fullFrame,
          width: fullFrame.width,
          height: fullFrame.height,
        });
      }
      if (extracted.ids.length === 0 || extracted.dynamic) {
        const kind = cssFilterKind(extracted.text);
        if (kind) {
          collections.cssFilterExpressions.push({
            ...location,
            kind,
            dynamic: extracted.dynamic,
            expression: extracted.text,
          });
        } else if (extracted.dynamic || (extracted.text && extracted.text.includes('url(#'))) {
          collections.filterReferences.push({
            ...location,
            id: null,
            element: tag,
            fullFrame: fullFrame.fullFrame,
            width: fullFrame.width,
            height: fullFrame.height,
            dynamic: true,
            expression: extracted.text,
          });
        }
      }
    }

    for (const attrName of URL_REF_ATTRS) {
      const attr = attrs.get(attrName);
      if (!attr) continue;
      const extracted = extractAttributeReferences(attr, constants);
      for (const refId of extracted.ids) {
        collections.urlReferences.push({
          ...location,
          id: refId,
          attribute: attrName,
          element: tag,
          fullFrame: fullFrame.fullFrame,
          width: fullFrame.width,
          height: fullFrame.height,
        });
      }
      if (extracted.dynamic && extracted.text && extracted.text.includes('url(')) {
        collections.unresolvedReferences.push({
          ...location,
          id: null,
          attribute: attrName,
          element: tag,
          reason: 'dynamic-url-reference',
          expression: extracted.text,
        });
      }
    }
  };

  const visit = (node, inDefs, activeFilter) => {
    if (!node) return;
    if (ts.isJsxElement(node)) {
      const tag = getTagName(node.openingElement.tagName, sourceFile);
      const idAttr = findAttr(node.openingElement, 'id', sourceFile);
      const staticId = idAttr ? staticAttrValue(idAttr, constants) : undefined;
      const nextFilter =
        tag === 'filter'
          ? { id: typeof staticId === 'string' && staticId.length > 0 ? staticId : '<dynamic>' }
          : activeFilter;
      handleElement(node, node.openingElement, node.children, inDefs, activeFilter);
      for (const attribute of node.openingElement.attributes.properties) {
        if (ts.isJsxAttribute(attribute) && attribute.initializer) {
          if (ts.isJsxExpression(attribute.initializer) && attribute.initializer.expression) {
            visit(attribute.initializer.expression, inDefs, nextFilter);
          }
        } else if (ts.isJsxSpreadAttribute(attribute)) {
          visit(attribute.expression, inDefs, nextFilter);
        }
      }
      for (const child of node.children) visit(child, inDefs || tag === 'defs', nextFilter);
      return;
    }
    if (ts.isJsxSelfClosingElement(node)) {
      const tag = getTagName(node.tagName, sourceFile);
      const idAttr = findAttr(node, 'id', sourceFile);
      const staticId = idAttr ? staticAttrValue(idAttr, constants) : undefined;
      const nextFilter =
        tag === 'filter'
          ? { id: typeof staticId === 'string' && staticId.length > 0 ? staticId : '<dynamic>' }
          : activeFilter;
      handleElement(node, node, [], inDefs, activeFilter);
      for (const attribute of node.attributes.properties) {
        if (ts.isJsxAttribute(attribute) && attribute.initializer) {
          if (ts.isJsxExpression(attribute.initializer) && attribute.initializer.expression) {
            visit(attribute.initializer.expression, inDefs, nextFilter);
          }
        } else if (ts.isJsxSpreadAttribute(attribute)) {
          visit(attribute.expression, inDefs, nextFilter);
        }
      }
      return;
    }
    if (ts.isJsxOpeningElement(node)) return;
    if (ts.isCallExpression(node)) handleCall(node);
    if (ts.isObjectLiteralExpression(node)) handleStyleObject(node);
    ts.forEachChild(node, (child) => visit(child, inDefs, activeFilter));
  };

  for (const statement of sourceFile.statements) visit(statement, false, null);
  return { svgElementNodes: svgCount, svgElementsByComponent };
}

function summarize(collections, componentList, fileCount, lineCount) {
  const filterDefinitions = collections.filterDefinitions;
  const filterReferences = collections.filterReferences;
  const definitionsWith = (category) =>
    filterDefinitions.filter((entry) => (entry.categories || []).includes(category)).length;
  const staticCandidates = componentList.filter((entry) => entry.classification === 'static-candidate');
  const animatedComponents = componentList.filter((entry) => entry.classification === 'animated-indicator');
  const helperComponents = componentList.filter((entry) => entry.classification === 'helper');
  const componentComputations = collections.potentialRepeatedComputations.filter(
    (entry) => entry.scope === 'component',
  );
  return {
    fileCount,
    lineCount,
    svgElementNodes: collections.svgElementNodes || 0,
    filterDefinitionCount: filterDefinitions.length,
    turbulenceFilterDefinitionCount: definitionsWith('turbulence'),
    shadowFilterDefinitionCount: definitionsWith('shadow'),
    glowFilterDefinitionCount: definitionsWith('glow'),
    blurFilterDefinitionCount: definitionsWith('blur'),
    filterReferenceCount: filterReferences.length,
    fullFrameFilterReferenceCount: filterReferences.filter((entry) => entry.fullFrame).length,
    turbulencePrimitiveCount: collections.turbulencePrimitives.length,
    patternDefinitionCount: collections.patternDefinitions.length,
    patternReferenceCount: collections.patternReferences.length,
    fullFramePatternFillCount: collections.fullFramePatterns.length,
    cssFilterExpressionCount: collections.cssFilterExpressions.length,
    mappedElementCount: collections.mappedElements.length,
    mapCallCount: collections.mappedElements.filter((entry) => entry.kind === 'map').length,
    arrayFromCallCount: collections.mappedElements.filter((entry) => entry.kind === 'Array.from').length,
    repeatHelperCallCount: collections.mappedElements.filter((entry) => entry.kind === 'repeat-helper').length,
    componentCount: componentList.length,
    staticCandidateCount: staticCandidates.length,
    animatedComponentCount: animatedComponents.length,
    helperComponentCount: helperComponents.length,
    potentialRepeatedComputationCount: collections.potentialRepeatedComputations.length,
    componentRepeatedComputationCount: componentComputations.length,
    duplicateDefinitionIdCount: collections.duplicateDefinitionIds.length,
    unresolvedReferenceCount: collections.unresolvedReferences.length,
  };
}

function filterCollectionsForFiles(collections, collectionsWithSvg, files) {
  const fileSet = new Set(files);
  const matches = (entry) => fileSet.has(entry.file);
  return {
    svgElementNodes: files.reduce(
      (total, file) => total + ((collectionsWithSvg.svgElementsByFile || {})[file] || 0),
      0,
    ),
    filterDefinitions: collections.filterDefinitions.filter(matches),
    filterReferences: collections.filterReferences.filter(matches),
    turbulencePrimitives: collections.turbulencePrimitives.filter(matches),
    patternDefinitions: collections.patternDefinitions.filter(matches),
    patternReferences: collections.patternReferences.filter(matches),
    fullFramePatterns: collections.fullFramePatterns.filter(matches),
    cssFilterExpressions: collections.cssFilterExpressions.filter(matches),
    mappedElements: collections.mappedElements.filter(matches),
    potentialRepeatedComputations: collections.potentialRepeatedComputations.filter(matches),
    duplicateDefinitionIds: collections.duplicateDefinitionIds.filter((entry) =>
      entry.definitions.some((definition) => fileSet.has(definition.file)),
    ),
    unresolvedReferences: collections.unresolvedReferences.filter(matches),
  };
}

function filterCollectionsForComponent(collections, collectionsWithSvg, component) {
  const matches = (entry) => entry.file === component.file && entry.component === component.name;
  return {
    svgElementNodes:
      (collectionsWithSvg.svgElementNodesByComponent || {})[`${component.file}#${component.name}`] || 0,
    filterDefinitions: [],
    filterReferences: collections.filterReferences.filter(matches),
    turbulencePrimitives: collections.turbulencePrimitives.filter(matches),
    patternDefinitions: [],
    patternReferences: collections.patternReferences.filter(matches),
    fullFramePatterns: collections.fullFramePatterns.filter(matches),
    cssFilterExpressions: collections.cssFilterExpressions.filter(matches),
    mappedElements: collections.mappedElements.filter(matches),
    potentialRepeatedComputations: collections.potentialRepeatedComputations.filter(matches),
    duplicateDefinitionIds: [],
    unresolvedReferences: collections.unresolvedReferences.filter(matches),
  };
}

function importCollectionsForScene(subset) {
  return {
    filterDefinitions: subset.filterDefinitions || [],
    filterReferences: subset.filterReferences,
    turbulencePrimitives: subset.turbulencePrimitives || [],
    patternDefinitions: subset.patternDefinitions || [],
    patternReferences: subset.patternReferences,
    fullFramePatterns: subset.fullFramePatterns,
    cssFilterExpressions: subset.cssFilterExpressions,
    mappedElements: subset.mappedElements,
    potentialRepeatedComputations: subset.potentialRepeatedComputations,
    duplicateDefinitionIds: subset.duplicateDefinitionIds,
    unresolvedReferences: subset.unresolvedReferences,
    svgElementNodes: subset.svgElementNodes || 0,
  };
}

function buildScenes(collections, components, files) {
  const scenes = [];
  const sceneComponentName = /^(Scene\d+|S\d+[A-Za-z0-9_]*|Act\d+)$/;
  const componentSceneFiles = new Set();
  for (const component of components) {
    if (!component.hasJsx || !sceneComponentName.test(component.name)) continue;
    componentSceneFiles.add(component.file);
    const subset = filterCollectionsForComponent(collections, collections, component);
    scenes.push({
      name: component.name,
      file: component.file,
      line: component.line,
      column: component.column,
      basis: 'component-name',
      files: [component.file],
      componentNames: [component.name],
      evidence: { staticIndicators: true, measuredBottlenecks: false, thresholdApplied: false },
      summary: summarize(importCollectionsForScene(subset), [component], 1, 0),
      findings: {
        filterReferences: subset.filterReferences,
        patternReferences: subset.patternReferences,
        mappedElements: subset.mappedElements,
        potentialRepeatedComputations: subset.potentialRepeatedComputations,
      },
    });
  }
  const fileScenePattern = /^(workshop|park|landscape|device|s\d+|act\d+|scene\d+)$/i;
  for (const file of files) {
    if (componentSceneFiles.has(file)) continue;
    const base = path.basename(file).replace(/\.[^.]+$/, '');
    if (!fileScenePattern.test(base)) continue;
    const fileComponents = components.filter((entry) => entry.file === file);
    const subset = filterCollectionsForFiles(collections, collections, [file]);
    scenes.push({
      name: base,
      file,
      line: null,
      column: null,
      basis: 'file-name',
      files: [file],
      componentNames: fileComponents.map((entry) => entry.name),
      evidence: { staticIndicators: true, measuredBottlenecks: false, thresholdApplied: false },
      summary: summarize(importCollectionsForScene(subset), fileComponents, 1, 0),
      findings: {
        filterReferences: subset.filterReferences,
        patternReferences: subset.patternReferences,
        mappedElements: subset.mappedElements,
        potentialRepeatedComputations: subset.potentialRepeatedComputations,
      },
    });
  }
  scenes.sort((a, b) => a.file.localeCompare(b.file) || a.name.localeCompare(b.name));
  return scenes;
}

function analyzeFiles(options) {
  const root = path.resolve(options.root || process.cwd());
  const viewport = options.viewport || DEFAULT_VIEWPORT;
  const name = options.name || path.basename(options.directory || 'target');
  const files = (options.files || []).map((file) => path.resolve(root, file));
  const parsedFiles = files.map((file) => {
    const content = fs.readFileSync(file, 'utf8');
    const kind = file.endsWith('.tsx') || file.endsWith('.jsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    const sourceFile = ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true, kind);
    return { file, content, sourceFile, lines: content.split(/\r?\n/).length };
  });
  const constants = collectConstants(parsedFiles);
  const collections = {
    filterDefinitions: [],
    filterReferences: [],
    turbulencePrimitives: [],
    patternDefinitions: [],
    patternReferences: [],
    fullFramePatterns: [],
    cssFilterExpressions: [],
    definitionIds: [],
    duplicateDefinitionIds: [],
    urlReferences: [],
    mappedElements: [],
    potentialRepeatedComputations: [],
    unresolvedReferences: [],
    svgElementNodes: 0,
    svgElementsByFile: {},
    svgElementNodesByComponent: {},
  };
  const components = [];
  const relativeFiles = [];
  for (const parsed of parsedFiles) {
    const relative = toPosix(path.relative(root, parsed.file));
    relativeFiles.push(relative);
    const fileComponents = collectComponents({ ...parsed, root });
    const fileResult = analyzeFile({ ...parsed, root, constants, viewport }, collections, fileComponents);
    collections.svgElementNodes += fileResult.svgElementNodes;
    collections.svgElementsByFile[relative] = fileResult.svgElementNodes;
    for (const [componentName, count] of fileResult.svgElementsByComponent.entries()) {
      collections.svgElementNodesByComponent[`${relative}#${componentName}`] = count;
    }
    components.push(...fileComponents);
  }

  const definitionById = new Map();
  for (const definition of collections.definitionIds) {
    if (definition.id === '<dynamic>') continue;
    if (!definitionById.has(definition.id)) definitionById.set(definition.id, []);
    definitionById.get(definition.id).push(definition);
  }
  for (const [id, definitions] of definitionById.entries()) {
    if (definitions.length > 1) {
      collections.duplicateDefinitionIds.push({
        id,
        file: definitions[0].file,
        line: definitions[0].line,
        column: definitions[0].column,
        definitions,
      });
    }
  }
  const filterById = new Map();
  for (const definition of collections.filterDefinitions) {
    if (!filterById.has(definition.id)) filterById.set(definition.id, definition);
  }
  const patternById = new Map();
  for (const definition of collections.patternDefinitions) {
    if (!patternById.has(definition.id)) patternById.set(definition.id, definition);
  }
  for (const reference of collections.filterReferences) {
    const definition = reference.id ? filterById.get(reference.id) : null;
    reference.resolved = Boolean(definition);
    reference.categories = definition ? definition.categories : [];
    if (reference.id && !definition) {
      collections.unresolvedReferences.push({
        ...reference,
        attribute: 'filter',
        reason: 'undefined-filter-reference',
      });
    }
  }
  for (const reference of collections.urlReferences) {
    const pattern = patternById.get(reference.id);
    if (pattern) {
      collections.patternReferences.push({
        ...reference,
        patternFile: pattern.file,
        patternLine: pattern.line,
      });
      if (reference.fullFrame) collections.fullFramePatterns.push({ ...reference });
    } else if (!definitionById.has(reference.id)) {
      collections.unresolvedReferences.push({
        ...reference,
        reason: 'undefined-url-reference',
      });
    }
  }
  const fullFrameFilters = collections.filterReferences.filter((entry) => entry.fullFrame);
  const target = {
    name,
    path: toPosix(path.relative(root, options.directory || files[0] || root)),
    files: relativeFiles,
    evidence: {
      staticIndicators: true,
      measuredBottlenecks: false,
      thresholdApplied: false,
      note: EVIDENCE_NOTE,
    },
    summary: summarize(
      collections,
      components,
      relativeFiles.length,
      parsedFiles.reduce((total, parsed) => total + parsed.lines, 0),
    ),
    measuredBottlenecks: [],
    components: components.map((component) => ({
      name: component.name,
      file: component.file,
      line: component.line,
      column: component.column,
      hasJsx: component.hasJsx,
      classification: component.classification,
      dynamicSignals: component.dynamicSignals,
    })),
    staticCandidates: components
      .filter((component) => component.classification === 'static-candidate')
      .map((component) => ({
        name: component.name,
        file: component.file,
        line: component.line,
        column: component.column,
        reason: 'no static animation token in component body',
      })),
    animatedCandidates: components
      .filter((component) => component.classification === 'animated-indicator')
      .map((component) => ({
        name: component.name,
        file: component.file,
        line: component.line,
        column: component.column,
        signals: component.dynamicSignals,
      })),
    filterDefinitions: collections.filterDefinitions,
    filterReferences: collections.filterReferences,
    turbulencePrimitives: collections.turbulencePrimitives,
    patternDefinitions: collections.patternDefinitions,
    patternReferences: collections.patternReferences,
    fullFrameFilters,
    fullFramePatterns: collections.fullFramePatterns,
    cssFilterExpressions: collections.cssFilterExpressions,
    duplicateDefinitionIds: collections.duplicateDefinitionIds,
    unresolvedReferences: collections.unresolvedReferences,
    mappedElements: collections.mappedElements,
    potentialRepeatedComputations: collections.potentialRepeatedComputations,
    scenes: buildScenes(collections, components, relativeFiles),
  };
  return target;
}

function analyzeTarget(targetPath, options = {}) {
  const root = path.resolve(options.root || process.cwd());
  const directory = path.resolve(root, targetPath);
  const files = collectSourceFiles(directory);
  return analyzeFiles({
    root,
    name: options.name || path.basename(directory),
    directory,
    files,
    viewport: options.viewport || DEFAULT_VIEWPORT,
  });
}

function analyzeRepository(options = {}) {
  const root = path.resolve(options.root || process.cwd());
  const viewport = options.viewport || DEFAULT_VIEWPORT;
  const allTargets = discoverTargets(root);
  let selected = allTargets;
  if (Array.isArray(options.targets) && options.targets.length > 0) {
    selected = [];
    for (const requested of options.targets) {
      const byName = allTargets.find((target) => target.name === requested);
      if (byName) {
        selected.push(byName);
        continue;
      }
      const asPath = path.isAbsolute(requested) ? requested : path.resolve(root, requested);
      selected.push({ name: path.basename(asPath), path: asPath });
    }
  }
  const targets = selected.map((target) =>
    analyzeTarget(target.path, { root, name: target.name, viewport }),
  );
  return {
    schemaVersion: SCHEMA_VERSION,
    analyzer: 'scene-complexity-analyzer',
    evidenceClass: EVIDENCE_CLASS,
    evidenceNote: EVIDENCE_NOTE,
    thresholdsApplied: [],
    measuredBottlenecks: [],
    viewport,
    targets,
  };
}

function formatTargetHuman(target) {
  const lines = [];
  const summary = target.summary;
  lines.push(`## ${target.name}`);
  lines.push(`Path: ${target.path}`);
  lines.push(`Files: ${summary.fileCount} · Lines: ${summary.lineCount} · SVG elements: ${summary.svgElementNodes}`);
  lines.push('Evidence: static source indicators only; measured bottlenecks: none; thresholds: none.');
  lines.push('');
  lines.push('Summary indicators:');
  lines.push(
    `- Filters: ${summary.filterDefinitionCount} defs (turbulence ${summary.turbulenceFilterDefinitionCount}, shadow ${summary.shadowFilterDefinitionCount}, glow ${summary.glowFilterDefinitionCount}, blur ${summary.blurFilterDefinitionCount}); ${summary.filterReferenceCount} refs (${summary.fullFrameFilterReferenceCount} full-frame)`,
  );
  lines.push(
    `- feTurbulence primitives: ${summary.turbulencePrimitiveCount}; CSS filter expressions: ${summary.cssFilterExpressionCount}`,
  );
  lines.push(
    `- Patterns: ${summary.patternDefinitionCount} defs; ${summary.patternReferenceCount} refs (${summary.fullFramePatternFillCount} full-frame fills)`,
  );
  lines.push(
    `- Mapped elements: ${summary.mappedElementCount} (map ${summary.mapCallCount}, Array.from ${summary.arrayFromCallCount}, repeat helper ${summary.repeatHelperCallCount})`,
  );
  lines.push(
    `- Components: ${summary.componentCount} (static candidates ${summary.staticCandidateCount}, animated indicators ${summary.animatedComponentCount}, helpers ${summary.helperComponentCount})`,
  );
  lines.push(
    `- Potential repeated computations: ${summary.potentialRepeatedComputationCount} (${summary.componentRepeatedComputationCount} inside components)`,
  );
  lines.push(
    `- Duplicate definition IDs: ${summary.duplicateDefinitionIdCount}; unresolved references: ${summary.unresolvedReferenceCount}`,
  );
  lines.push('');

  const addRefList = (title, entries, format) => {
    if (!entries || entries.length === 0) return;
    lines.push(`${title} (${entries.length}):`);
    for (const entry of entries) {
      lines.push(`- ${format(entry)} — ${entry.file}:${entry.line}:${entry.column}`);
    }
    lines.push('');
  };
  addRefList(
    'Filter definitions',
    target.filterDefinitions,
    (entry) =>
      `#${entry.id} categories=[${entry.categories.join(',')}] region=${JSON.stringify(entry.region)} areaMultiplier=${entry.regionAreaMultiplier}`,
  );
  addRefList(
    'feTurbulence primitives',
    target.turbulencePrimitives,
    (entry) =>
      `filter=#${entry.filterId || '?'} baseFrequency=${entry.baseFrequency} numOctaves=${entry.numOctaves} seed=${entry.seed}`,
  );
  addRefList(
    'Filter references',
    target.filterReferences,
    (entry) =>
      `#${entry.id || '?'} on <${entry.element}>${entry.fullFrame ? ' [FULL-FRAME]' : ''}${entry.component ? ` in ${entry.component}` : ''}${entry.resolved === false ? ' [UNRESOLVED]' : ''}`,
  );
  addRefList(
    'CSS filter expressions',
    target.cssFilterExpressions,
    (entry) =>
      `${entry.kind} expression=${JSON.stringify(entry.expression)}${entry.component ? ` in ${entry.component}` : ''}`,
  );
  addRefList(
    'Pattern definitions',
    target.patternDefinitions,
    (entry) => `#${entry.id} width=${entry.width} height=${entry.height} units=${entry.patternUnits}`,
  );
  addRefList(
    'Pattern references',
    target.patternReferences,
    (entry) => `#${entry.id} on <${entry.element}> attr=${entry.attribute}${entry.fullFrame ? ' [FULL-FRAME]' : ''}`,
  );
  addRefList(
    'Duplicate SVG definition IDs',
    target.duplicateDefinitionIds,
    (entry) =>
      `#${entry.id} defined ${entry.definitions.length}x at ${entry.definitions
        .map((definition) => `${definition.file}:${definition.line}`)
        .join(', ')}`,
  );
  addRefList(
    'Unresolved references',
    target.unresolvedReferences,
    (entry) => `${entry.reason} #${entry.id || '?'} attr=${entry.attribute || 'filter'} on <${entry.element || '?'}>`,
  );
  addRefList('Static component candidates', target.staticCandidates, (entry) => `${entry.name} (${entry.reason})`);
  addRefList(
    'Animated component indicators',
    target.animatedCandidates,
    (entry) => `${entry.name} signals=${entry.signals.map((signal) => signal.name).join(',')}`,
  );
  addRefList(
    'Mapped elements',
    target.mappedElements,
    (entry) =>
      `${entry.kind}${entry.name ? `(${entry.name})` : ''}${entry.component ? ` in ${entry.component}` : ' at module scope'}`,
  );
  if (target.potentialRepeatedComputations.length > 0) {
    const grouped = new Map();
    for (const entry of target.potentialRepeatedComputations) {
      const key = `${entry.component || '<module>'}|${entry.kind}|${entry.name || ''}|${entry.file}`;
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(entry);
    }
    lines.push(`Potential repeated computations (${target.potentialRepeatedComputations.length}):`);
    for (const entries of grouped.values()) {
      const first = entries[0];
      lines.push(
        `- ${first.component || '<module>'} ${first.kind}${first.name ? ` ${first.name}` : ''} ×${entries.length}: ${entries
          .map((entry) => `${entry.file}:${entry.line}`)
          .join(', ')}`,
      );
    }
    lines.push('');
  }
  if (target.scenes.length > 0) {
    lines.push(`Scenes statically identifiable (${target.scenes.length}):`);
    for (const scene of target.scenes) {
      const s = scene.summary;
      lines.push(
        `- ${scene.name} (${scene.basis}) ${scene.file}${scene.line ? `:${scene.line}` : ''}: filterRefs=${scene.findings.filterReferences.length}, fullFrameFilterRefs=${s.fullFrameFilterReferenceCount}, patternRefs=${s.patternReferenceCount}, mapped=${s.mappedElementCount}, computations=${s.potentialRepeatedComputationCount}, staticCandidates=${s.staticCandidateCount}, animatedIndicators=${s.animatedComponentCount}`,
      );
    }
    lines.push('');
  }
  return lines.join('\n');
}

function formatHumanReport(report) {
  const lines = [];
  lines.push('# Scene Complexity Analyzer Report');
  lines.push('');
  lines.push(`Evidence class: ${report.evidenceClass}`);
  lines.push(`Note: ${report.evidenceNote}`);
  lines.push(`Viewport: ${report.viewport.width}x${report.viewport.height}`);
  lines.push(`Targets: ${report.targets.length}`);
  lines.push('');
  for (const target of report.targets) lines.push(formatTargetHuman(target));
  return `${lines.join('\n')}\n`;
}

function parseArgs(argv) {
  const args = {
    root: process.cwd(),
    format: 'human',
    target: [],
    viewport: '1080x1920',
    outJson: null,
    outHuman: null,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const item = argv[index];
    if (!item.startsWith('--')) continue;
    const eq = item.indexOf('=');
    const key = eq >= 0 ? item.slice(2, eq) : item.slice(2);
    const value = eq >= 0 ? item.slice(eq + 1) : undefined;
    const takeValue = () => {
      if (eq >= 0) return value;
      if (argv[index + 1] === undefined || argv[index + 1].startsWith('--')) {
        throw new Error(`Missing value for --${key}`);
      }
      index += 1;
      return argv[index];
    };
    if (key === 'help') args.help = true;
    else if (key === 'root') args.root = takeValue();
    else if (key === 'format') args.format = takeValue();
    else if (key === 'target') args.target.push(takeValue());
    else if (key === 'viewport') args.viewport = takeValue();
    else if (key === 'out-json') args.outJson = takeValue();
    else if (key === 'out-human') args.outHuman = takeValue();
    else if (key === 'json') args.format = 'json';
    else if (key === 'human') args.format = 'human';
    else if (key === 'list') args.list = true;
    else throw new Error(`Unknown option --${key}`);
  }
  return args;
}

function parseViewport(value) {
  const match = /^(\d+)x(\d+)$/.exec(String(value));
  if (!match) throw new Error(`Invalid --viewport value "${value}" (expected WIDTHxHEIGHT)`);
  return { width: Number(match[1]), height: Number(match[2]) };
}

function usage() {
  return [
    'Usage: node remotion-entry/scripts/scene-complexity-analyzer.cjs [options]',
    '',
    'Offline static analyzer for SVG filter/pattern/geometry complexity indicators.',
    'No render, no thresholds, no pass/fail gate.',
    '',
    'Options:',
    '  --root <dir>              Repository root (default: current working directory)',
    '  --target <name|path>      Analyze one target (repeatable; default: all discovered targets)',
    '  --format <human|json|both> Output format (default: human)',
    '  --json                    Shorthand for --format json',
    '  --human                   Shorthand for --format human',
    '  --viewport <WxH>          Viewport for full-frame detection (default: 1080x1920)',
    '  --out-json <file>         Write JSON report to file',
    '  --out-human <file>        Write human-readable report to file',
    '  --list                    List discovered targets and exit',
    '  --help                    Show this help',
  ].join('\n');
}

function main(argv) {
  const args = parseArgs(argv);
  if (args.help) {
    process.stdout.write(`${usage()}\n`);
    return 0;
  }
  const root = path.resolve(args.root);
  if (args.list) {
    for (const target of discoverTargets(root)) {
      process.stdout.write(`${target.name}\t${toPosix(path.relative(root, target.path))}\n`);
    }
    return 0;
  }
  if (!['human', 'json', 'both'].includes(args.format)) {
    throw new Error(`Invalid --format "${args.format}" (expected human, json, or both)`);
  }
  const report = analyzeRepository({
    root,
    targets: args.target,
    viewport: parseViewport(args.viewport),
  });
  const jsonText = `${JSON.stringify(report, null, 2)}\n`;
  const humanText = formatHumanReport(report);
  if ((args.format === 'json' || args.format === 'both') && args.outJson) {
    fs.mkdirSync(path.dirname(path.resolve(args.outJson)), { recursive: true });
    fs.writeFileSync(args.outJson, jsonText);
    process.stdout.write(`Wrote JSON report: ${args.outJson}\n`);
  } else if (args.format === 'json') {
    process.stdout.write(jsonText);
  }
  if ((args.format === 'human' || args.format === 'both') && args.outHuman) {
    fs.mkdirSync(path.dirname(path.resolve(args.outHuman)), { recursive: true });
    fs.writeFileSync(args.outHuman, humanText);
    process.stdout.write(`Wrote human report: ${args.outHuman}\n`);
  } else if (args.format === 'human') {
    process.stdout.write(humanText);
  }
  if (args.format === 'both' && !args.outJson && !args.outHuman) {
    process.stdout.write(jsonText);
    process.stdout.write(humanText);
  }
  return 0;
}

module.exports = {
  SCHEMA_VERSION,
  EVIDENCE_CLASS,
  EVIDENCE_NOTE,
  DEFAULT_VIEWPORT,
  discoverTargets,
  collectSourceFiles,
  analyzeFiles,
  analyzeTarget,
  analyzeRepository,
  formatHumanReport,
  formatTargetHuman,
  parseArgs,
  parseViewport,
};

if (require.main === module) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
