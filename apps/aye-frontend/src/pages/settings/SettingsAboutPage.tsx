import { Orbit } from 'lucide-react'
import { version } from '../../../package.json'

export default function SettingsAboutPage() {
  return (
    <section className="settings-pane" aria-labelledby="settings-about-title">
      <div className="settings-about-identity">
        <span className="settings-about-mark"><Orbit size={25} aria-hidden="true" /></span>
        <div>
          <h2 className="settings-pane-title" id="settings-about-title">aye-aye <small>v{version}</small></h2>
          <p className="settings-pane-desc">ORBIT · 面向远程主机的 AI 桌面工作区。</p>
        </div>
      </div>
      <div className="settings-credits">
        <h3>开源致谢</h3>
        <ul>
          <li><a href="https://github.com/sam70361/aora-bot" target="_blank" rel="noreferrer">Powered by Aora Bot</a></li>
          <li><a href="https://github.com/deepseek-ai/deepseek-harness" target="_blank" rel="noreferrer">DeepSeek Harness</a></li>
        </ul>
      </div>
    </section>
  )
}
