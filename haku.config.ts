import { defineExtension } from 'haku-sdk/extension'
import { blocked, protection, recent, top } from './src/capabilities.ts'
import { complications } from './src/complications.ts'
import blockedWidget from './src/blocked.ts'
import protectionWidget from './src/protection.ts'
import recentWidget from './src/recent.ts'
import topWidget from './src/top.ts'

export default defineExtension({
  id: 'satorusaka.adguard-home',
  title: 'AdGuard Home',
  description: 'Pause ad blocking from a display, and see what your own AdGuard Home blocks.',
  icon: 'shield',
  iconFile: 'icon.png',
  repository: 'satorusaka/haku-adguard-home',
  version: '1.1.0',
  haku: '0.3.0',
  widgets: [protectionWidget, blockedWidget, topWidget, recentWidget],
  complications,
  capabilities: [protection, blocked, top, recent],
  settings: [
    { key: 'address', label: 'AdGuard Home address', type: 'address' },
    { key: 'user', label: 'User name' },
    { key: 'password', label: 'Password', secret: true },
  ],
  apiKey: { setting: 'password' },
  runtime: {
    module: 'src/module.ts',
    refreshSeconds: 15,
    actions: true,
    local: [{ setting: 'address', protocols: ['http', 'https'], purpose: 'Reads what AdGuard Home blocks and for which devices, and pauses or resumes protection when you tap a button' }],
    sendTo: { password: ['local:address'] },
  },
})
