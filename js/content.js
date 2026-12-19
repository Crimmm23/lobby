// ============================================================
//  夜行大厅 · 内容配置
//  想换成自己的内容？只改这个文件就够了。
// ============================================================
window.LOBBY_CONTENT = {
  siteName: '夜行大厅',
  siteNameEn: 'THE NIGHT LOBBY',
  tagline: '推开门，这里收藏着照片、声音，还有关于我的一切。',

  // ── 关于我（点东墙上的画框看）──────────────────────────
  owner: {
    placeholder: true,
    name: '夜行客',
    role: '大厅的主人',
    avatar: '', // 例：'assets/photos/avatar.jpg'
    tags: ['摄影', '游戏', '音乐'],
    bio: [
      '欢迎来到夜行大厅。',
      '这里以后会放进我拍的照片、想说的话，还有喜欢的音乐。',
      '现在还是预展——先随便逛逛吧。'
    ],
    links: []
  },

  // ── 照片墙（北墙 · THE ARCHIVE）────────────────────────
  // 换成自己的照片：
  //   1) 把图片放进 assets/photos/
  //   2) 在下面任意一项里加 src: 'assets/photos/xxx.jpg'
  // 没有 src 的会显示程序生成的占位图。
  // 照片数量随意（建议 9–16 张）；aspect 只是占位图的比例。
  photos: [
    { title: '凌晨两点',     caption: '最后一班地铁开走以后，城市才慢慢露出它的轮廓。', art: 'city',    aspect: 1.5,  seed: 3  },
    { title: '夏日海岸',     caption: '咸咸的风，把整个下午都吹慢了。',                 art: 'sunset',  aspect: 1.5,  seed: 8  },
    { title: '山路',         caption: '走累了就回头看，云在脚下。',                     art: 'mountain',aspect: 0.78, seed: 12 },
    { title: '雨窗',         caption: '雨把街灯揉成了模糊的暖色。',                     art: 'rain',    aspect: 0.8,  seed: 17 },
    { title: '书桌一角',     caption: '台灯亮着，时间就有了形状。',                     art: 'desk',    aspect: 1.35, seed: 21 },
    { title: '夏夜',         caption: '抬头的时候，刚好有流星经过。',                   art: 'stars',   aspect: 1.5,  seed: 26 },
    { title: '夜班电车',     caption: '窗外每一盏灯，都是一个没讲完的故事。',           art: 'train',   aspect: 1.45, seed: 31 },
    { title: '花店门口',     caption: '老板说，这束花今天开得最好。',                   art: 'flowers', aspect: 0.9,  seed: 35 },
    { title: '霓虹街',       caption: '雨后的霓虹，是这座城市的心跳。',                 art: 'neon',    aspect: 0.82, seed: 40 },
    { title: '月升',         caption: '月亮升起来的时候，世界安静了一拍。',             art: 'moon',    aspect: 1.25, seed: 44 },
    { title: '老唱片',       caption: '唱针落下，旧时光开始转。',                       art: 'vinyl',   aspect: 1.0,  seed: 49 },
    { title: '天台的黄昏',   caption: '风很大，我们都没有说话。',                       art: 'dusk',    aspect: 1.4,  seed: 53 },
    { title: '看海',         caption: '看海是最便宜的旅行。',                           art: 'sea',     aspect: 1.5,  seed: 58 },
    { title: '生日',         caption: '愿望说出来就不灵了，所以只给你看照片。',         art: 'cake',    aspect: 1.1,  seed: 62 }
  ],

  // ── 开场加载画面上的三张相纸（可随时换图、改标题和说明）────
  // 在「内容工坊 → 加载画面照片」里就能直接改；默认给三张手绘占位。
  loadingPhotos: [
    { title: '凌晨两点', caption: '最后一班地铁开走以后，城市才慢慢露出它的轮廓。', art: 'city',  aspect: 0.86, seed: 3  },
    { title: '老唱片',   caption: '唱针落下，旧时光开始转。',                       art: 'vinyl', aspect: 0.86, seed: 49 },
    { title: '夏夜',     caption: '抬头的时候，刚好有流星经过。',                   art: 'stars', aspect: 0.86, seed: 26 }
  ],

  // ── 复古电视（东墙）───────────────────────────────────
  // 把 B 站视频的 BV 号贴进 bvid；直接贴分享链接也行。
  video: {
    bvid: '',
    title: '午夜放映',
    caption: '这里以后会播放我的视频。'
  },

  // ── 唱片机里的合成氛围音乐 ────────────────────────────
  music: {
    title: '午夜电台'
  }
};
