import { ChevronRight } from "lucide-react";
import { Dialog } from "./ui";

const steps = [
  [
    "灵感墙",
    "收藏一篇笔记",
    "先确认当前品牌。点「快速收藏」粘贴链接或上传图片。想连图文一起保存？在电脑上安装收藏插件，打开小红书笔记后点击插件，选好品牌再收藏。",
  ],
  [
    "内容库",
    "写下自己的观点",
    "打开灵感，在「我的思考」里写下你赞同或不同意的地方。点「开始创作」边看参考边写稿，也可以在灵感墙多选几篇一起参考。草稿会自动保存到内容库。",
  ],
  [
    "图文风格库",
    "制作配图（可选）",
    "选好风格后点「下载 Skill」。解压后用浏览器打开 examples 里的 HTML 示例，修改文字、导出 PNG，再回到稿件添加发布图片。",
  ],
  [
    "发布排期",
    "安排发布",
    "写完后把稿件设为「待发布」，在日历上点日期选稿件。到时请自行在小红书发布，回到稿件点「已发布」，填入作品链接和实际发布时间。",
  ],
  [
    "数据复盘",
    "看看哪篇值得再写",
    "选择已发布的稿件，手动录入数据，或用插件从创作者中心采集。核对品牌和作品后保存，隔几天再记录一次，比较阅读量和收藏量的变化。",
  ],
  [
    "数据备份",
    "留一份本地备份",
    "数据只保存在当前浏览器。换设备或清除网站数据前，点「导出全部数据」，确认备份文件已下载。换到新浏览器后，在这里导入备份。",
  ],
];

export function BeginnerGuide({
  close,
  go,
}: {
  close: () => void;
  go: (page: string) => void;
}) {
  return (
    <Dialog title="新手引导" close={close}>
      <ol className="beginner-guide">
        {steps.map(([page, title, text], i) => (
          <li key={page}>
            <b aria-hidden="true">0{i + 1}</b>
            <div>
              <div className="guide-heading">
                <h3>{title}</h3>
                <button
                  aria-label={"前往" + page}
                  onClick={() => {
                    close();
                    go(page);
                  }}
                >
                  {page}
                  <ChevronRight aria-hidden="true" />
                </button>
              </div>
              <p>{text}</p>
            </div>
          </li>
        ))}
      </ol>
    </Dialog>
  );
}
