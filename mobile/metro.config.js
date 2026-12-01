// Metro for the phone app. The app also uses shared code from ../src (types, the Supabase data layer,
// money and plan logic), which the web app uses too. Packages imported by that shared code are taken
// from this app's own node_modules, so there is only ever one copy of React and Supabase.
const { getDefaultConfig } = require('expo/metro-config')
const path = require('path')

const projectRoot = __dirname
const sharedRoot = path.resolve(projectRoot, '..', 'src')
const config = getDefaultConfig(projectRoot)

config.watchFolders = [sharedRoot]

const isBare = (name) => !name.startsWith('.') && !name.startsWith('/') && !name.startsWith('@shared/') && !name.startsWith('@/')

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (context.originModulePath.startsWith(sharedRoot + path.sep) && isBare(moduleName)) {
    // The shared icon helpers use the web icon set; the phone uses the same icons from lucide-react-native.
    const name = moduleName === 'lucide-react' ? 'lucide-react-native' : moduleName
    return context.resolveRequest({ ...context, originModulePath: path.join(projectRoot, 'package.json') }, name, platform)
  }
  return context.resolveRequest(context, moduleName, platform)
}

module.exports = config
