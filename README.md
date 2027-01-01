# 粵拼日日打

每天 5 分钟，用 iPhone 英文键盘练粤拼打字（不打声调）。给会讲广东话、会普通话拼音、只想学会打字的人用。

- 纯 HTML/CSS/JS，零依赖、不用构建，放在 GitHub Pages 就能用，装到主屏幕后可以离线使用
- 打完一个音节按空格才判题；打错时自动识别是哪种「普通话拼音习惯」（y→j、zh→z、io→oe、漏了 p/t/k……）并弹出对应的规则卡
- 11 个单元，排成一条小巴路线；每个音节在课程里只打一遍（带新音的词最多顺带复习 1 个旧音），把所有音都体验过就够了，不靠重复灌输
- 每关按一次打对的比例给星（80% 过关，90% 两星，97% 三星）
- 整句连打：100 句原创日常口语，句间不停顿，小巴随着打字往前开；打错只标红错的声母或韵母，最后只补考打错的词
  - 练什么：自动针对弱项 / 指定韵母 / 自订文字（简繁都行，自动标音）
  - 一局多长：5、8、15 句，或限时 1、3 分钟；粤拼提示可选「字上注音（默认）/ 卡住先出 / 唔提示」，设置会记住
- 错字进复习本，按 1/2/4/7/15 天的间隔自动混进之后的练习
- 正反馈：连击音阶、连击称号、每日 XP 圆环、连续打卡、速度纪录、三星彩纸

## 本地运行

```
node scripts/serve.mjs      # http://localhost:5173
npm test                    # 核心逻辑 + 词库一致性测试
node scripts/verify-data.mjs  # 对照 rime-cantonese 字表核对词库读音（字表放在 .cache/）
```

## 发布

推到 GitHub 仓库，在 Settings → Pages 里选 `main` 分支根目录。改了文件后把 `sw.js` 里的 `VERSION` 加一，手机上的离线缓存才会更新。

## 目录

- `src/data/units.js`：单元、关卡、词库
- `src/data/sentences.js`：整句连打的句库
- `src/core/flow.js`：整句连打的选句、判题、补考、计分（界面在 `src/ui/flow-view.js`，街景在 `src/ui/scene.js`）
- `src/core/text.js`、`src/data/lexicon.js`：自订文字的断句和标音；字典由 `scripts/build-lexicon.mjs` 生成
- `src/core/traps.js`：陷阱规则卡和识别规则
- `src/core/session.js`：一局练习的状态机（判题、重做、统计）
- `src/core/progress.js`：星级、XP、打卡、错题复习
- `src/app.js`：界面
- `src/ui/fx.js`：音效、彩纸、朗读

## 数据来源

- `src/data/lexicon.js` 的读音来自 [rime-cantonese](https://github.com/rime/rime-cantonese)（CanCLID，CC BY 4.0，已去声调并精简），简繁对照来自 [OpenCC](https://github.com/BYVoid/OpenCC)（Apache-2.0）
- 句库、街景插画和动画为本项目原创
