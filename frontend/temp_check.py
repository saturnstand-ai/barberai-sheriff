# -*- coding: utf-8 -*-
from pathlib import Path
text = Path('src/pages/HairstyleStudio.tsx').read_text(encoding='utf-8')
start = text.find('{isLoading ?')
print(text[start:start+80])
