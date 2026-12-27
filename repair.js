const fs = require('fs');

// Yeh Sahi Wala Code hai (Bina Hindi text ke)
const cleanCode = `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
});`;

// Yeh purani file ko overwrite kar dega
fs.writeFileSync('vite.config.js', cleanCode);

console.log("✅ CONFIG FILE FIXED! Ab build chalega.");
```
4.  **Save (Ctrl+S)** karo aur band kar do.

---

### **Step 2: Script Run Karo (Fix)**

Ab wapas Black Window mein ye command chalao:

```bash
node repair.js
```

Agar usne likha **"✅ CONFIG FILE FIXED!"**, toh samajh lo kaam ho gaya.

---

### **Step 3: Final Build (Ab error nahi aayega)**

Ab apna final command chalao:

```bash
npm run build