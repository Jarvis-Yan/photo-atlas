const labels = {
  "全部地点": ["All places", "すべての場所"],
  "暂无摄影足迹。": ["No photo journeys here yet.", "ここにはまだ撮影の足跡がありません。"],
  "查看照片信息": ["View photo information", "写真情報を見る"],
  "返回照片": ["Back to photo", "写真に戻る"],
  "查看大图": ["View full size", "大きく表示"],
  "摄影足迹": [
    "Photo journey",
    "撮影の足跡"
  ],
  "旅行路线地图": [
    "Travel map",
    "旅の地図"
  ],
  "正在读取作品…": [
    "Loading photos…",
    "写真を読み込み中…"
  ],
  "筛选": [
    "Filters",
    "絞り込み"
  ],
  "拍摄记录": [
    "Photo log",
    "撮影記録"
  ],
  "摄影足迹地图": [
    "Photo locations",
    "撮影地マップ"
  ],
  "地图加载中…": [
    "Loading map…",
    "地図を読み込み中…"
  ],
  "地点导航": [
    "Browse places",
    "撮影地を選択"
  ],
  "返回全图": [
    "Show full map",
    "全体地図へ"
  ],
  "打开当前照片": [
    "Open current photo",
    "この写真を開く"
  ],
  "按拍摄日期切换": [
    "Browse by date",
    "撮影日で移動"
  ],
  "拍摄时间轴": [
    "Photo timeline",
    "撮影タイムライン"
  ],
  "按拍摄时间浏览照片": [
    "Browse photos by date",
    "撮影順に写真を表示"
  ],
  "上一张照片": [
    "Previous photo",
    "前の写真"
  ],
  "下一张照片": [
    "Next photo",
    "次の写真"
  ],
  "没有符合当前筛选的作品。": [
    "No matching photos.",
    "該当する写真はありません。"
  ],
  "清除筛选": [
    "Clear filters",
    "絞り込みを解除"
  ],
  "返回路线": [
    "Back to journey",
    "旅の地図へ戻る"
  ],
  "筛选足迹": [
    "Filter journey",
    "足跡を絞り込む"
  ],
  "完成": [
    "Done",
    "完了"
  ],
  "地点待补充": [
    "Unknown place",
    "場所未登録"
  ],
  "待补": [
    "—",
    "—"
  ],
  "日期待补充": [
    "Unknown date",
    "日付未登録"
  ],
  "地点推测": [
    "Approximate location",
    "推定地"
  ],
  "打开": [
    "Open",
    "開く"
  ],
  "日期待补": [
    "Undated",
    "日付未登録"
  ],
  "没有照片": [
    "No photos",
    "写真なし"
  ],
  "个地点": [
    "places",
    "か所"
  ],
  "张作品": [
    "photos",
    "枚"
  ],
  "地图显示地点的大致范围": [
    "Map shows the approximate area",
    "おおよその範囲を表示中"
  ],
  "这张照片暂无公开坐标": [
    "No public coordinates for this photo",
    "この写真の座標は非公開です"
  ],
  "地图未加载，点击重试": [
    "Retry loading the map",
    "地図を再読み込み"
  ],
  "作品读取失败，点击重试": [
    "Retry loading photos",
    "写真を再読み込み"
  ]
};

export function label(text, locale = document.documentElement.lang) {
  const pair = labels[text];
  return (locale === "en" ? pair?.[0] : locale === "ja" ? pair?.[1] : text) ?? text;
}
