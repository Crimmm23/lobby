// ============================================================
//  夜行大厅 · 内容配置
//  想换成自己的内容？只改这个文件就够了。
// ============================================================
window.LOBBY_CONTENT = {
  siteName: '夜行大厅',
  siteNameEn: 'THE NIGHT LOBBY',
  tagline: '推开门，走进我的夜晚。',

  // ── 关于我（点东墙上的画框看）──────────────────────────
  owner: {
    placeholder: true,
    name: '夜行客',
    role: '主人',
    avatar: '', // 例：'assets/photos/avatar.jpg'
    tags: ['摄影', '游戏', '音乐'],
    bio: [
      '欢迎来到夜行大厅。'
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
    { title: '凌晨两点',     caption: '', art: 'city',    aspect: 1.5,  seed: 3  },
    { title: '夏日海岸',     caption: '', art: 'sunset',  aspect: 1.5,  seed: 8  },
    { title: '山路',         caption: '', art: 'mountain',aspect: 0.78, seed: 12 },
    { title: '雨窗',         caption: '', art: 'rain',    aspect: 0.8,  seed: 17 },
    { title: '书桌一角',     caption: '', art: 'desk',    aspect: 1.35, seed: 21 },
    { title: '夏夜',         caption: '', art: 'stars',   aspect: 1.5,  seed: 26 },
    { title: '夜班电车',     caption: '', art: 'train',   aspect: 1.45, seed: 31 },
    { title: '花店门口',     caption: '', art: 'flowers', aspect: 0.9,  seed: 35 },
    { title: '霓虹街',       caption: '', art: 'neon',    aspect: 0.82, seed: 40 },
    { title: '月升',         caption: '', art: 'moon',    aspect: 1.25, seed: 44 },
    { title: '老唱片',       caption: '', art: 'vinyl',   aspect: 1.0,  seed: 49 },
    { title: '天台的黄昏',   caption: '', art: 'dusk',    aspect: 1.4,  seed: 53 },
    { title: '看海',         caption: '', art: 'sea',     aspect: 1.5,  seed: 58 },
    { title: '生日',         caption: '', art: 'cake',    aspect: 1.1,  seed: 62 }
  ],

  // ── 开场加载画面上的三张相纸（可随时换图、改标题和说明）────
  // 在「内容工坊 → 加载画面照片」里就能直接改；默认给三张手绘占位。
  loadingPhotos: [
    { title: '凌晨两点', caption: '', art: 'city',  aspect: 0.86, seed: 3  },
    { title: '老唱片',   caption: '', art: 'vinyl', aspect: 0.86, seed: 49 },
    { title: '夏夜',     caption: '', art: 'stars', aspect: 0.86, seed: 26 }
  ],

  // ── 复古电视（东墙）───────────────────────────────────
  // 把 B 站视频的 BV 号贴进 bvid；直接贴分享链接也行。
  video: {
    bvid: '',
    title: '午夜放映',
    caption: ''
  },

  // ── 唱片机里的合成氛围音乐 ────────────────────────────
  music: {
    title: '午夜电台'
  }
};
