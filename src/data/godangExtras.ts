export type GodangExtraProject = {
  slug: string;
  title: string;
  eventTitle: string;
  shortDescription: string;
  thumbnailUrl: string | null;
  videoUrl: string | null;
};

function normalizeTitle(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9\u0e00-\u0e7f]+/g, "").trim();
}

const GODANG_EXTRAS_BY_TITLE: Readonly<Record<string, readonly GodangExtraProject[]>> = {
  "storiesunfold": [
    {
      "slug": "escape-rolling-fd6f2396",
      "title": "Escape Rolling",
      "eventTitle": "HamsterHub GameJamX",
      "shortDescription": "ได้รับรางวัลชนะเลิศจาก \"HamsterHub GameJamX\" ด้วยเกม \"Escape Rolling\" ที่ทีมทำภายใน 48 ชั่วโมงจากธีม “ร้อน” เกมให้ผู้เล่นเป็นลูกชิ้นกระโดดผ่านผักและสิ่งกีดขวางในหม้อสุกี้แบบ platformer ผมร่วมคิดแนวเกมตั้งแต่ต้น แล้วเขียนระบบคะแนนกับระบบโมดูลของสิ่งของในหม้อด้วย Unity และ C# ส่วนการเคลื่อนที่และการชนของลูกชิ้นผมเขียนร่วมกับเพื่อน ทั้งการเคลื่อนที่ การชน และคะแนนเป็นแกนของการเล่น เพราะผู้เล่นต้องบังคับลูกชิ้นให้กระโดดผ่านสิ่งกีดขวาง โดยเกมต้องตรวจการชนและนับคะแนนตามสิ่งที่เกิดขึ้นระหว่างทาง\n\n        ตอนแรกผมกับทีมคิดเกมที่มีระบบเยอะกว่านี้มาก คล้ายเกมขนาดใหญ่ที่ต้องทำหลายอย่างพร้อมกัน จนเริ่มเ",
      "thumbnailUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/member/6595630d26083d766c3c2497/2026-11-27/cover-fp_i6P-792e9a99cda151d2.png",
      "videoUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/member/6595630d26083d766c3c2497/2026-11-27/video-escape-rolling-under20MB-80ed1d26d2c13741.mp4"
    }
  ],
  "lookatthesky": [
    {
      "slug": "project-banana-987935e4",
      "title": "Project_BaNaNa",
      "eventTitle": "All for One University : Game",
      "shortDescription": "ลิงหนึ่งตัว ห้านาที และแล็บที่กำลังจะพัง!\nเสียงสัญญาณเตือนดังลั่น เตาปฏิกรณ์สว่างวาบ ส่วนนักวิทยาศาสตร์กำลังวิ่งกันหัวหมุน\n\nเล่นเป็นลิงจอมป่วนในเกมก่อวินาศกรรมมุมมองบุคคลที่หนึ่ง หยิบและขว้างของใส่เครื่องจักร หลบเหล่านักวิทยาศาสตร์ที่พยายามซ่อมความเสียหาย และเติม \n\nเกจระเบิดให้ครบ 100% ก่อนหมดเวลา 5 นาที ถ้าถูกจับได้ การทดลองก็จบทันที!",
      "thumbnailUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/member/69452519b6b4418a47156325/2026-10-25/cover-ChatGPT-Image-Oct-25-2026-03_34_23-AM-d2c83eb68dbb27fd.png",
      "videoUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/member/69452519b6b4418a47156325/2026-10-25/video-upload-7f99e3442c2ca4bb.mov"
    },
    {
      "slug": "dear-sieng",
      "title": "DEAR SIENG",
      "eventTitle": "Hamster AI Camp",
      "shortDescription": "https://ozonz1.itch.io/dear-sieng",
      "thumbnailUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/795987911627374622/2026-06-01/cover-Screenshot-2026-06-01-232704-8ced597d64e74980.png",
      "videoUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/795987911627374622/2026-06-01/video-1020-43f70adbcb55abcb.mp4"
    },
    {
      "slug": "hot-banana",
      "title": "Hot banana",
      "eventTitle": "GameJamX",
      "shortDescription": "https://tsukasay.itch.io/hot-banana",
      "thumbnailUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/795987911627374622/2026-06-01/cover-cutscene_1-d7067705540ada10.png",
      "videoUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/795987911627374622/2026-06-01/video-106-e701d33999de3d37.mp4"
    }
  ],
  "microimmersivesiminitializeoverrideprotocol": [
    {
      "slug": "tao-the-heart-remembers-fd703a74",
      "title": "TAO — The Heart Remembers",
      "eventTitle": "Game jam",
      "shortDescription": "โลกของ TAO ถูกไฟเผาจนเหลือแค่ไฟใหญ่สามดวง ที่มีผู้คุมกฎสามตนปกครองอยู่\nเราเล่นเป็นชายที่ภรรยาถูกไฟคลอกตาย เขาเชื่อว่าเป็นฝีมือของผู้คุมกฎ จึงออกตามล่าผู้คุมทั้งสามตน \nในโลกนี้ใช้การ์ดในการสู้\nบนโต๊ะมี 5 ช่อง เราวางการ์ดลงช่อง พอจบเทิร์น การ์ดจะตีศัตรูที่อยู่ตรงข้าม\nระหว่างเรากับบอสมีลูกไฟพลังชีวิตอยู่หนึ่งลูก ถ้าเราตีช่องตรงข้ามที่ว่างอยู่ ดาเมจของเราจะดึงลูกไฟมาฝั่งเรา ถ้าบอสตีเราได้ ก็ดึงกลับไป เหมือนการชักเย่อ ใครดึงมาสุดฝั่งตัวเองก่อนก็ชนะ",
      "thumbnailUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/member/691f26335716b89181cdc84e/2026-11-27/cover-cover_D_second_forms-549e7f61b702b261.png",
      "videoUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/member/691f26335716b89181cdc84e/2026-11-27/video-1127-d48533aef8683b8a.mp4"
    },
    {
      "slug": "sovereign-9cc1b0b0",
      "title": "SOVEREIGN",
      "eventTitle": "All for One University : Game",
      "shortDescription": "เกม Co-op Soul-Lite สไตล์ Dark Fantasy ผสมกับ Futuristic ที่ผู้เล่นทั้งคู่จะต้องร่วมมือกำจัดบอสและแก้ Puzzle ตามจุดต่างๆ โดยใช้จุดเด่นของอาวุธตัวเองในการผ่านเกมนี้",
      "thumbnailUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/member/691f264e5716b89181cdc853/2026-10-25/cover-image-cf3c95020762a7b2.png",
      "videoUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/member/691f264e5716b89181cdc853/2026-10-25/video-2026-10-24-22-46-51-948c34051029a6e2.mp4"
    }
  ],
  "chiangraitokmitl": [
    {
      "slug": "devgamespec",
      "title": "DevgameSpec",
      "eventTitle": "AI Camp Season 2",
      "shortDescription": "เป็นการจัดสเปคคอมแล้วนำไปเทียบกับเกมนั้นๆว่ารันได้กี่ FPS",
      "thumbnailUrl": "https://media.mediaquest.uk/profile-projects/566534248140374016/2026-06-21/cover-image_2026-06-21_183711333-7810d901741bffdc.webp",
      "videoUrl": "https://media.mediaquest.uk/profile-projects/566534248140374016/2026-06-21/video-Desktop-2026.06.21-16.43.58.15-5ba6ee31b33bc170.mp4"
    }
  ],
  "growa": [
    {
      "slug": "fanguu",
      "title": "FANGUU",
      "eventTitle": "GameJamX",
      "shortDescription": "FANGUU เป็นเกม puzzle first person camera ในธีม\"ร้อน\"ที่พัฒนาด้วย Unity ในเวลา 3 วัน เล่าเรื่องของเด็กคนหนึ่งที่สั่งพัดลมแต่ถูกป้าข้างบ้านยึดพัดลมไป จึงต้องแอบเข้าบ้านป้าเพื่อชิงพัดลมคืน ผู้เล่นมีเวลา 60 วินาที ตามหากุญแจให้ครบ 3 ดอก เพื่อปลดล็อกห้องที่ป้าเก็บพัดลมไว้ โดยจะต้องคอยหลบป้าที่เดินไล่จับตลอดเวลา หากโดนจับได้หรือเวลาหมดลงก่อนเกมจะจบลงทันที",
      "thumbnailUrl": "https://media.mediaquest.uk/profile-projects/1081540856525357066/2026-08-08/cover-Screenshot_2026-04-27_034549-60c905795b7be2f7.webp",
      "videoUrl": "https://media.mediaquest.uk/profile-projects/1081540856525357066/2026-08-08/video-ov-271066c234e200ce.mov"
    }
  ],
  "floodlinkกล่องสื่อสารสองทางเพื่อผู้เปราะบางในภาวะน้ำท่วม": [
    {
      "slug": "smokesky-72789af4",
      "title": "SmokeSKY",
      "eventTitle": "Rainy Jam",
      "shortDescription": "เกมของผมเป็นเกมที่ผู้เล่นจะต้องเอาชีวิตรอดจากตุ๊กตายักษ์ที่มีธาตุแตกต่างกันโดยแต่ละธาตุจะแพ้สภาพอากาศที่ไม่เหมือนกันโดยผู้เล่นจะต้องมองท้องฟ้าเพื่อเปลี่ยนสภาพอากาศเพื่อง่ายสำหรับการต่อสู้กับมอนเตอร์แต่ละธาตุ แล้วก็จะมีการใช้ยาเพื่อเพิ่มบัฟและจำทำให้ไม่เกินการหลอนอีกด้วย",
      "thumbnailUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/903249823044612166/2026-09-09/cover-Gemini_Generated_Image_2sryxd2sryxd2sry-4886e20e5ba69bcd.webp",
      "videoUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/903249823044612166/2026-09-09/video-0802-259ff04ee02e79bd.mp4"
    },
    {
      "slug": "endlessnoon",
      "title": "EndlessNoon",
      "eventTitle": "GameJamX",
      "shortDescription": "เกมที่ผู้เล่นจะต้องหาทางออกจากดาวดวงนี้เพราะแดดของดาวดวงนี้ร้อนเกินไป",
      "thumbnailUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/903249823044612166/2026-06-03/cover-Logo-5bdb44e3e6dbc6b9.png",
      "videoUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/903249823044612166/2026-06-03/video-EndLessNoonGameJamX-7d1ee4eae67af5db.mp4"
    },
    {
      "slug": "4-1",
      "title": "ผักซิ่ง กับคนดำ 4 + 1 คน",
      "eventTitle": "NSC2026 [Pat]",
      "shortDescription": "เดือน7",
      "thumbnailUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/1053524169746296912/2026-06-02/cover-wwww-31745ac9bf26fc6e.png",
      "videoUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/1053524169746296912/2026-06-02/video-upload-2ebdbc63b6ea5a1f.mp4"
    }
  ],
  "5minstillwedown": [
    {
      "slug": "tesla-of-the-galaxy-a252df6e",
      "title": "Tesla of the galaxy",
      "eventTitle": "Game jam",
      "shortDescription": "เป็นเกมยานที่มียานเป็นรถเทสล่าบินได้ติดอาวุธอวากาศธีมโรคไลท์ที่ผ่านด่านแบบEndlessโดยทุกครั้งที่กำจัดศัตรูและผ่านด่านไปยานเอ้ยรถของเราจะแข็งแกร่งขึ้นและผ่านไประยะนึงเราจะสามารถพัฒนาEvo!!!รถของเราสู่ขั่นต่อไปได้ไงล้าาาา",
      "thumbnailUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/member/691f0ce45716b89181cdc750/2026-10-26/cover-cover_630x500-9dde9d4f2b9657c5.png",
      "videoUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/member/691f0ce45716b89181cdc750/2026-10-26/video-f3b8dfd8-5096-40ba-a23f-b8d50fe5ac63-da9bb6b4d5d29e56.mp4"
    }
  ],
  "drainguard": [
    {
      "slug": "ashed",
      "title": "Ashed",
      "eventTitle": "GameJamX",
      "shortDescription": "เกมที่คุณจะต้องเอาตัวรอดจากนรกด้วยการทำน้ำเเข็งใสเพื่อสร้างเเต้มบุญเพื่อหนีออกไปจากที่นี่",
      "thumbnailUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/873567285812543509/2026-06-03/cover-Screenshot-2026-06-02-213301-66b3774c63bacef0.png",
      "videoUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/873567285812543509/2026-06-03/video-VID_20260603_061829_909-58aed4b8efca6118.mp4"
    },
    {
      "slug": "ride-alert",
      "title": "Ride Alert",
      "eventTitle": "IC2",
      "shortDescription": "web application ที่จะทำให้ผู้ใช้รู้ป้ายรถที่จะลงเเละผู้ขับจะรู้จำนวนที่ชัดเจนของผู้โดยสารเเต่ละป้ายด้วยAIใน3วัน",
      "thumbnailUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/873567285812543509/2026-06-03/cover-Screenshot-2026-05-12-185149-30f99d9eec7af9eb.png",
      "videoUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/873567285812543509/2026-06-03/video-NSC-732c05c72f8da230.mp4"
    }
  ],
  "smartparkin": [
    {
      "slug": "waepoint-9cc240e9",
      "title": "Waepoint",
      "eventTitle": "All for One University : Software",
      "shortDescription": "Awe เป็นเว็บแอปสำหรับนักท่องเที่ยวและร้านค้าท้องถิ่น โดยร้านจะมีระบบcheckin เมื่อลูกค้าอยู่ในบริเวณร้านเป็นเวลาหนึ่งก็จะได้รับcoinซึ่งนำไปแลกส่วนลดได้ และเมื่อจ่ายเงินกับร้านก็จะได้รับเงินเพิ่มอีก ลูกค้าสามารถนำcoinไปแลกส่วนลด หรือกดสุ่มของสะสมจำนวนจำกัดบนเว็บไซต์ได้",
      "thumbnailUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/member/6ad075cd63bc78324ac8ba71/2026-10-25/cover-IMG_2763-59fcef9204addd50.jpeg",
      "videoUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/member/6ad075cd63bc78324ac8ba71/2026-10-25/video-6-L1t9JlIW6agSSgQCNVqlB2V9O0H6QhHnS6623vAjw-e1f7b3e429971022.mov"
    }
  ],
  "playererror": [
    {
      "slug": "fanguu",
      "title": "FANGUU",
      "eventTitle": "GameJamX",
      "shortDescription": "FANGUU เป็นเกม puzzle first person camera ในธีม\"ร้อน\"ที่พัฒนาด้วย Unity ในเวลา 3 วัน เล่าเรื่องของเด็กคนหนึ่งที่สั่งพัดลมแต่ถูกป้าข้างบ้านยึดพัดลมไป จึงต้องแอบเข้าบ้านป้าเพื่อชิงพัดลมคืน ผู้เล่นมีเวลา 60 วินาที ตามหากุญแจให้ครบ 3 ดอก เพื่อปลดล็อกห้องที่ป้าเก็บพัดลมไว้ โดยจะต้องคอยหลบป้าที่เดินไล่จับตลอดเวลา หากโดนจับได้หรือเวลาหมดลงก่อนเกมจะจบลงทันที",
      "thumbnailUrl": "https://media.mediaquest.uk/profile-projects/1081540856525357066/2026-08-08/cover-Screenshot_2026-04-27_034549-60c905795b7be2f7.webp",
      "videoUrl": "https://media.mediaquest.uk/profile-projects/1081540856525357066/2026-08-08/video-ov-271066c234e200ce.mov"
    },
    {
      "slug": "phun",
      "title": "PHUN",
      "eventTitle": "IC2",
      "shortDescription": "",
      "thumbnailUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/1081540856525357066/2026-06-12/cover-Gemini_Generated_Image_rw3mpjrw3mpjrw3m-980369712cf35c20.png",
      "videoUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/1081540856525357066/2026-06-12/video-Phun-8175be45f16f4d1c.mp4"
    },
    {
      "slug": "revalue-98779ac4",
      "title": "revalue",
      "eventTitle": "All for One University : Software",
      "shortDescription": "ReValue คือเว็บแอปซื้อขายของมือสองสำหรับนักศึกษา มีเอไอช่วยทั้งฝั่งคนซื้อและคนขาย และเงินถูกพักไว้ในระบบจนผู้ซื้อได้ของ\nเว็บใช้งานจริงได้ที่ https://revalue-green.vercel.app (การจ่ายเงินยังเป็นโหมดทดสอบ)",
      "thumbnailUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/member/69a8c2399ab21d2780cc7aee/2026-10-25/cover-Screenshot-2026-10-25-120608-54f59d50ee14243b.png",
      "videoUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/member/69a8c2399ab21d2780cc7aee/2026-10-25/video-Present-a991db3077472046.mp4"
    }
  ],
  "reslash": [
    {
      "slug": "what-the-flood-9cc07e0a",
      "title": "WHAT THE FLOOD",
      "eventTitle": "All for One University : Game",
      "shortDescription": "คุณได้รับบทบาทเป็นผู้ดูแลชุมชนที่ได้รับประกาศจากรัฐบาลว่า \"ฝนจะตกหนักและจะเกิดน้ําท่วมเป็นเวลา 5 วัน\" คุณจึงต้องท่าทุกวิถีทางเพื่อปกป้องหมู่บ้านนี้ไว้ให้ได้ภายใต้",
      "thumbnailUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/member/697a12ad32cf71afd70478e5/2026-10-25/cover-WTHEFLOODImage1-ea72d2f0b818c8d2.png",
      "videoUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/member/697a12ad32cf71afd70478e5/2026-10-25/video-Desktop-2026.10.25-11.41.19.07-e66d0eb8610e40bc.mp4"
    }
  ],
  "tripora": [
    {
      "slug": "tourtotrip-98746c85",
      "title": "TourToTrip",
      "eventTitle": "All for One University : Software",
      "shortDescription": "TourtoTrip (เที่ยวใกล้ใจ) เว็บแอปค้นหาที่เที่ยวและโปรโมชั่นในกรุงเทพฯ ผ่านแผนที่ ร้านค้าสร้างโปรและส่งให้แอดมินอนุมัติก่อนเผยแพร่ได้ โดยวางโมเดลรายได้จากแพ็กเกจเพิ่มการมองเห็นของร้านค้า\nหน้าเว็บ ไซต์----https://triporay-8b1a8.web.app/\nหน้าเว็บ ของ Partners----https://triporay-8b1a8.web.app/pages/merchant.html",
      "thumbnailUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/member/69b4001f27fd161693d73931/2026-10-25/cover-Screenshot-2026-10-25-115406-2676618e08f6573e.png",
      "videoUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/member/69b4001f27fd161693d73931/2026-10-25/video-software_46_TripOraY_25-b5e6414be7e17160.mp4"
    }
  ],
  "เครื่องดมทุเรียนอัจฉริยะ": [
    {
      "slug": "project-submit_6add987f4cc997f19cc10ace-9cc10ace",
      "title": "จมูกแมลงหวี่",
      "eventTitle": "All for One University : IOT",
      "shortDescription": "ผลไม้ส่งออกอย่างทุเรียนมักเสียหายจากการสุกเกินหรือเน่าระหว่างทาง ซึ่งตรวจด้วยตาได้ยาก ทีมเราจึงออกแบบ \"จมูกแมลงหวี่\" อุปกรณ์ IoT บน ESP32 ที่ดมกลิ่นด้วยเซนเซอร์แก๊ส แล้วประมวลผลด้วย FlyHash อัลกอริทึมเลียนแบบสมองแมลงหวี่ที่เบาพอจะรันบนบอร์ดเล็ก ๆ ได้ ใช้ติดตั้งที่ล้งหรือในตู้คอนเทนเนอร์ เพื่อแจ้งเตือนคุณภาพผลไม้แบบเรียลไทม์",
      "thumbnailUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/member/6ad4820e7b0149da4ae6760a/2026-10-25/cover-preview-1eaa3d49fb850217.webp",
      "videoUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/member/6ad4820e7b0149da4ae6760a/2026-10-25/video-Main-Edit-719f89eeb2070ca0.mp4"
    }
  ],
  "roomrun": [
    {
      "slug": "portfolio-22352194",
      "title": "Portfolio",
      "eventTitle": "Hall of fame",
      "shortDescription": "พอร์ตโฟลิโอ้ของผมเองครับ\nhttps://portfolio-mu-coral-ntej634ejw.vercel.app/",
      "thumbnailUrl": null,
      "videoUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/member/69bd267f27fd161693d7cb7d/2026-10-25/video-2026-09-27-17-52-27-f3b78ecb70bdbb8e.mp4"
    }
  ],
  "fogfearofguilt": [
    {
      "slug": "stories-unfold-98757599",
      "title": "Stories Unfold",
      "eventTitle": "All for One University : Game",
      "shortDescription": "เกมปริศนาในโลกหนังสือกระดาษ ที่พาผู้เล่นนั่งเรือย้อนเวลากลับไปช่วงน้ำท่วมใหญ่ปี 2554 ผู้เล่นต้องเตรียมรับมือ อพยพ ช่วยคน และแยกขยะ ผ่านการลงมือทำเอง ลองผิดลองถูก เพื่อให้เข้าใจว่าการเตรียมตัว การช่วยกัน และการแยกขยะ ช่วยลดผลกระทบจากน้ำท่วมได้",
      "thumbnailUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/member/6595630d26083d766c3c2497/2026-10-25/cover-image-1792904293550-bfb7c9470a19d2ec.jpg",
      "videoUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/member/6595630d26083d766c3c2497/2026-10-25/video-1025-5e09096c7c94aacd.mp4"
    }
  ],
  "projectnonex": [
    {
      "slug": "harnkhong-222ef25e",
      "title": "HarnKhong",
      "eventTitle": "All for One University : Software",
      "shortDescription": "HarnKhong (หารของ) คือแพลตฟอร์มเว็บไซต์ที่ช่วยให้ผู้ใช้งานสามารถแบ่งปันค่าใช้จ่ายในการซื้อสินค้าและบริการร่วมกับผู้อื่น เพื่อลดภาระค่าใช้จ่ายและเพิ่มความคุ้มค่า โดยผู้ใช้สามารถค้นหาสินค้าที่ต้องการหาร สร้างกลุ่มหรือเข้าร่วมกลุ่มที่มีอยู่ พร้อมระบบคำนวณค่าใช้จ่ายต่อคนอัตโนมัติ ติดตามยอดชำระ และจัดการสมาชิกภายในกลุ่ม\n\nนอกจากนี้ HarnKhong ยังมีแนวคิดพัฒนาระบบตัวกลางในการดูแลการชำระเงินและการสั่งซื้อ เพื่อช่วยลดความเสี่ยงจากการถูกหลอกลวงและสร้างความมั่นใจให้ผู้ใช้งาน โดยมุ่งเน้นให้นักเรียน นักศึกษา และบุคคลทั่วไปสามารถเข้าถึงสินค้าและบริการได้ในราคาที่ประหยัด ปลอดภัย และสะดวกยิ่งขึ้น",
      "thumbnailUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/member/69b7da4b27fd161693d76858/2026-10-25/cover-Screenshot-2026-10-24-213412-21654838cf30ffb9.png",
      "videoUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/member/69b7da4b27fd161693d76858/2026-10-25/video-upload-a694ae945474f149.mp4"
    }
  ],
  "dealerhub": [
    {
      "slug": "flood-shock-guard-9874e876",
      "title": "Flood Shock Guard",
      "eventTitle": "All for One University : IOT",
      "shortDescription": "ไฟรั่วลงน้ำท่วมมองไม่เห็น แต่คร่าชีวิตคนไทยแล้วนับสิบราย Flood Shock Guard คือเครื่องตรวจไฟรั่วที่ติดกับเสาไฟ ใช้หมุดโลหะ 6 จุดรอบเสาวัดแรงดันในน้ำ เพื่อบอกว่าไฟรั่วตรงไหนและห้ามเข้าใกล้กี่เมตร พร้อมเซนเซอร์ตัวเสาและเซนเซอร์คล้องสายที่ตรวจได้แม้พื้นแห้ง เมื่อพบไฟรั่ว ไฟแดงและไซเรนที่เสาจะเตือนทันที และจุดอันตรายจะขึ้นบนแผนที่สดผ่านเว็บ แอป และ LINE ให้คนเลี่ยงได้ และให้การไฟฟ้าส่งช่างไปถูกจุด\nทำให้ไฟในน้ำ \"มองเห็นได้\" ก่อนที่จะมีใครเดินเข้าไป",
      "thumbnailUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/member/6ab0c43f9af9ba29d6fc48ea/2026-10-25/cover-Screenshot-2026-10-25-115730-b6bf2de8ef6f1846.png",
      "videoUrl": "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/member/6ab0c43f9af9ba29d6fc48ea/2026-10-25/video-IOT_67_-4fe5f96f7f5640cc.mp4"
    }
  ]
};

export function getGodangExtrasForProjectTitle(title: string | null | undefined): readonly GodangExtraProject[] {
  if (!title) return [];
  return GODANG_EXTRAS_BY_TITLE[normalizeTitle(title)] ?? [];
}
