"""Joins the files in src/ into one deployable index.html:  python build.py"""
from pathlib import Path
src=Path(__file__).parent/'src'
css=(src/'styles.css').read_text(encoding='utf-8')
js='\n'.join((src/f).read_text(encoding='utf-8') for f in ['rules.js','data.js','services.js','ui.js','auth.js','driver.js','staff.js','project.js','main.js'])
html=f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>EV Charging &amp; Smart Parking Management System</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600;700&family=Barlow+Condensed:wght@600;700&display=swap">
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='5' fill='%23f4c01e'/><path d='M10 26V6h7a6 6 0 010 12h-7' fill='none' stroke='%23172730' stroke-width='4'/></svg>">
<style>
{css}</style>
</head>
<body>
<div id="app"></div>
<dialog id="modal"></dialog>
<div id="toasts" aria-live="polite"></div>
<noscript>This application needs JavaScript.</noscript>
<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js"></script>
<script>
"use strict";
{js}</script>
</body>
</html>'''
(src.parent/'index.html').write_text(html,encoding='utf-8')
