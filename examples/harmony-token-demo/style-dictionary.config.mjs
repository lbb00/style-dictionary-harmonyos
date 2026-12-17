import StyleDictionary from 'style-dictionary'
import { arktsFormat, harmonyResourceFormat } from '../../index.js'

export function createDictionary(theme) {
  const isBase = theme === 'base'
  return new StyleDictionary({
    log: { verbosity: 'silent' },
    source: [`examples/harmony-token-demo/tokens/${theme}.json`],
    hooks: { formats: { harmony: harmonyResourceFormat, arkts: arktsFormat } },
    platforms: {
      harmony: {
        transforms: ['name/snake', 'color/hex8'],
        buildPath: `examples/harmony-token-demo/entry/src/main/resources/${theme}/`,
        files: [
          { destination: 'element/color.json', format: 'harmony', filter: { $type: 'color' }, options: { resourceType: 'color' } },
          { destination: 'element/float.json', format: 'harmony', filter: { $type: 'dimension' }, options: { resourceType: 'float' } },
          { destination: 'element/string.json', format: 'harmony', filter: { $type: 'string' }, options: { resourceType: 'string' } },
        ],
      },
      ...(isBase ? {
        arkts: {
          transforms: ['name/constant', 'color/hex8android'],
          buildPath: 'examples/harmony-token-demo/entry/src/main/',
          files: [{
            destination: 'ets/generated/Tokens.ets',
            format: 'arkts',
            filter: token => token.$type === 'color' || token.$type === 'string',
          }],
        },
      } : {}),
    },
  })
}

export async function formatTheme(theme) {
  const dictionary = createDictionary(theme)
  const files = await dictionary.formatPlatform('harmony')
  if (theme === 'base') files.push(...await dictionary.formatPlatform('arkts'))
  return files.map(file => getGeneratedFile(theme, file))
}

export function getGeneratedFile(theme, file) {
  if (typeof file.output !== 'string') {
    throw new Error(`Style Dictionary did not produce ${theme}/${file.destination}`)
  }
  return { path: file.destination, output: file.output }
}

export function assertRequiredResources(outputs, theme, type, names) {
  const path = `examples/harmony-token-demo/entry/src/main/resources/${theme}/element/${type}.json`
  const resourceFile = outputs.get(path)
  if (typeof resourceFile !== 'string') throw new Error(`Missing generated HarmonyOS resource file: ${path}`)
  const resources = JSON.parse(resourceFile)[type]
  const available = new Set(resources.map(resource => resource.name))
  const missing = names.filter(name => !available.has(name))
  if (missing.length > 0) throw new Error(`Missing ${theme} HarmonyOS ${type} resources: ${missing.join(', ')}`)
}

export function assertRequiredConstants(outputs, names) {
  const path = 'examples/harmony-token-demo/entry/src/main/ets/generated/Tokens.ets'
  const source = outputs.get(path)
  if (typeof source !== 'string') throw new Error(`Missing generated ArkTS constants: ${path}`)
  const available = new Set([...source.matchAll(/export const ([A-Za-z_$][A-Za-z0-9_$]*):/g)].map(([, name]) => name))
  const missing = names.filter(name => !available.has(name))
  if (missing.length > 0) throw new Error(`Missing ArkTS constants used by the demo: ${missing.join(', ')}`)
}

export function findMismatchedColorConstants(outputs) {
  const resourceFile = outputs.get('examples/harmony-token-demo/entry/src/main/resources/base/element/color.json')
  const source = outputs.get('examples/harmony-token-demo/entry/src/main/ets/generated/Tokens.ets')
  if (typeof resourceFile !== 'string') throw new Error('Missing generated HarmonyOS resource file: examples/harmony-token-demo/entry/src/main/resources/base/element/color.json')
  if (typeof source !== 'string') throw new Error('Missing generated ArkTS constants: examples/harmony-token-demo/entry/src/main/ets/generated/Tokens.ets')
  const resourceColors = JSON.parse(resourceFile).color
  const constants = new Map([...source.matchAll(/export const ([A-Za-z_$][A-Za-z0-9_$]*): string = "([^"]+)"/g)]
    .map(([, name, value]) => [name, value]))
  return resourceColors
    .map(color => color.name.toUpperCase())
    .filter((constantName, index) => constants.get(constantName) !== resourceColors[index].value)
}
