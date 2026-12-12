export const settingsSections = [
  {id:'pet',label:'桌宠'},
  {id:'today',label:'今日'},
  {id:'theatre',label:'剧场'},
  {id:'privacy',label:'联动与隐私'},
] as const

export type SettingsSection = typeof settingsSections[number]['id']
export type SettingsOrientation = 'vertical' | 'horizontal'
export const DEFAULT_SETTINGS_SECTION: SettingsSection = 'pet'

export function settingsTabTarget(
  active: SettingsSection, key: string, orientation: SettingsOrientation,
): SettingsSection | undefined {
  const first = settingsSections[0].id
  const last = settingsSections[settingsSections.length-1].id
  if(key==='Home') return first
  if(key==='End') return last
  const previous = orientation==='vertical' ? 'ArrowUp' : 'ArrowLeft'
  const next = orientation==='vertical' ? 'ArrowDown' : 'ArrowRight'
  if(key!==previous && key!==next) return undefined
  const index = settingsSections.findIndex(section=>section.id===active)
  const offset = key===previous ? -1 : 1
  return settingsSections[(index+offset+settingsSections.length)%settingsSections.length].id
}
