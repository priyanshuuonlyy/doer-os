const fs = require('fs');
const path = require('path');

// Aapki styling file ka naam yahan likhein (e.g., 'style.css' ya 'App.css')
const filePath = path.join(__dirname, 'style.css'); 

if (fs.existsSync(filePath)) {
    let css = fs.readFileSync(filePath, 'utf8');

    console.log("Reading your CSS file...");

    // Basic Fixes: 
    // 1. Extra spaces hatana
    // 2. Semicolons check karna
    let fixedCss = css
        .replace(/\s+/g, ' ')           // Multiple spaces ko single space mein badalna
        .replace(/{\s*/g, ' {\n  ')      // Brackets ke baad new line
        .replace(/;\s*/g, ';\n  ')      // Semicolon ke baad new line
        .replace(/\s*}/g, '\n}\n')      // Closing bracket formatting
        .replace(/:\s*/g, ': ');        // Colon ke baad space

    fs.writeFileSync(filePath, fixedCss);
    console.log("✅ Success! Your styling in " + filePath + " has been cleaned up.");
} else {
    console.log("❌ Error: 'style.css' nahi mili! Check kijiye ki aapki CSS file ka naam sahi hai?");
}