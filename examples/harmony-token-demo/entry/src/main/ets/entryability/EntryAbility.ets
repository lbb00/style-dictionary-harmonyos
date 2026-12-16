import UIAbility from '@ohos.app.ability.UIAbility'
import hilog from '@ohos.hilog'
import type window from '@ohos.window'

export default class EntryAbility extends UIAbility {
  onWindowStageCreate(windowStage: window.WindowStage): void {
    windowStage.loadContent('pages/Index', (error) => {
      if (error.code) {
        hilog.error(0x0000, 'TokenDemo', 'Failed to load pages/Index: %{public}s', JSON.stringify(error))
      }
    })
  }
}
