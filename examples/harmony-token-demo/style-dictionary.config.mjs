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
