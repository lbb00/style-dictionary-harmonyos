import * as Tokens from '../generated/Tokens'

@Entry
@Component
struct Index {
  build() {
    Column({ space: 20 }) {
      Text($r('app.string.label_title'))
        .fontSize(28)
        .fontWeight(FontWeight.Bold)
        .fontColor($r('app.color.color_text'))
      Text($r('app.string.label_description'))
        .fontSize(16)
        .fontColor($r('app.color.color_text'))
      Row({ space: 12 }) {
        Circle()
          .width(40)
          .height(40)
          .fill($r('app.color.color_brand'))
        Column({ space: 4 }) {
          Text('鸿蒙颜色资源：color_brand')
            .fontSize(16)
            .fontColor($r('app.color.color_text'))
          Text(`ArkTS 常量：${Tokens.COLOR_BRAND}`)
            .fontSize(14)
            .fontColor($r('app.color.color_text'))
        }
      }
      .padding($r('app.float.space_card'))
      .backgroundColor($r('app.color.color_surface'))
      .borderRadius(16)
      Text(`ArkTS 文案：${Tokens.LABEL_TITLE}`)
        .fontSize(14)
        .fontColor($r('app.color.color_text'))
    }
    .width('100%')
    .height('100%')
    .justifyContent(FlexAlign.Center)
    .padding($r('app.float.space_page'))
    .backgroundColor($r('app.color.color_surface'))
  }
}
