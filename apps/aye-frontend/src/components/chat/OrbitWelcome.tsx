import { memo } from 'react'
import { ArrowRight, HardDrive, Rocket, ScrollText, ShieldCheck } from 'lucide-react'
import { AICharacter } from '@/components/ai-character/AICharacter'

const suggestions = [
  { title: '巡检主机', detail: '查看负载、内存和服务状态', prompt: '巡检这台主机：检查 CPU、内存、磁盘占用和主要服务状态，汇总需要关注的问题。', icon: ShieldCheck },
  { title: '排查日志', detail: '定位近期错误与相关服务', prompt: '查找这台主机最近的报错日志，按服务归类，列出错误时间和可能的排查方向。', icon: ScrollText },
  { title: '分析磁盘', detail: '定位大文件与高占用目录', prompt: '分析这台主机的磁盘占用，定位高占用目录和大文件，给出清理建议。', icon: HardDrive },
  { title: '准备部署', detail: '检查项目与部署前置条件', prompt: '检查当前项目的部署前置条件，列出需要确认的主机、运行环境和配置。', icon: Rocket },
]

export function OrbitWelcome() {
  return (
    <section className="orbit-welcome" aria-labelledby="orbit-welcome-title">
      <div className="orbit-welcome-copy">
        <h1 id="orbit-welcome-title">今天要处理<br />什么任务？</h1>
        <p>从排查故障到部署项目，把任务交给你的运维 Agent。</p>
      </div>
      <div className="orbit-figure">
        <svg className="orbit-rings" viewBox="0 0 320 200" aria-hidden="true" fill="none">
          <g transform="rotate(-24 160 100)">
            <ellipse cx="160" cy="100" rx="146" ry="57" />
            <ellipse cx="160" cy="100" rx="117" ry="45" strokeDasharray="2 4" />
            <circle className="orbit-ring-node" cx="296" cy="79.3" r="4.2" />
            <circle className="orbit-ring-node-secondary" cx="24" cy="121" r="3" />
          </g>
        </svg>
        <AICharacter state="idle" size={130} followPointer />
      </div>
    </section>
  )
}

export const OrbitTaskStarters = memo(function OrbitTaskStarters({ onChoose }: { onChoose: (prompt: string) => void }) {
  return (
    <section className="orbit-starters" aria-labelledby="orbit-starters-title">
      <h2 id="orbit-starters-title">从这些任务开始</h2>
      <div className="orbit-starter-grid">
        {suggestions.map(({ title, detail, prompt, icon: Icon }) => (
          <button type="button" key={title} className="orbit-starter" title="填入输入框" onClick={() => onChoose(prompt)}>
            <span className="orbit-starter-top">
              <span className="orbit-starter-icon"><Icon size={17} strokeWidth={1.65} aria-hidden="true" /></span>
              <ArrowRight size={15} strokeWidth={1.55} className="orbit-starter-arrow" aria-hidden="true" />
            </span>
            <strong>{title}</strong>
            <span className="orbit-starter-detail">{detail}</span>
          </button>
        ))}
      </div>
    </section>
  )
})
