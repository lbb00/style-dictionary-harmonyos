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
        .textAlign(TextAlign.Center)
      Text($r('app.string.label_description'))
        .fontSize(16)
        .fontColor($r('app.color.color_text'))
        .textAlign(TextAlign.Center)
      Row({ space: 12 }) {
        Circle()
          .width(40)
          .height(40)
          .fill($r('app.color.color_brand'))
        Column({ space: 4 }) {
          Text('当前主题资源：color_brand')
            .fontSize(16)
            .fontColor($r('app.color.color_text'))
          Text(`ArkTS 基准常量（固定）：${Tokens.COLOR_BRAND}`)
            .fontSize(14)
            .fontColor($r('app.color.color_text'))
        }
        .alignItems(HorizontalAlign.Start)
      }
      .padding($r('app.float.space_card'))
      .backgroundColor($r('app.color.color_card'))
      .borderRadius(16)
      Text(`ArkTS 基准文案（固定）：${Tokens.LABEL_TITLE}`)
        .fontSize(14)
        .fontColor($r('app.color.color_text'))
        .textAlign(TextAlign.Center)
    }
    .width('100%')
    .height('100%')
    .justifyContent(FlexAlign.Center)
    .padding($r('app.float.space_page'))
    .backgroundColor($r('app.color.color_surface'))
  }
}
