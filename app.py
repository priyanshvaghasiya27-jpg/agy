import time
import requests
import xml.etree.ElementTree as ET
from bs4 import BeautifulSoup
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
cache = {
    "data": None,
    "last_fetched": 0
}
CACHE_DURATION = 3600  # 1 hour cache

def parse_feed_content(xml_content):
    root = ET.fromstring(xml_content)
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    
    all_updates = []
    
    for entry in root.findall('atom:entry', ns):
        date_str = entry.find('atom:title', ns).text
        entry_link = entry.find('atom:link', ns).attrib.get('href', '')
        entry_id = entry.find('atom:id', ns).text if entry.find('atom:id', ns) is not None else ''
        
        content_elem = entry.find('atom:content', ns)
        content_html = content_elem.text if content_elem is not None else ""
        
        soup = BeautifulSoup(content_html, 'html.parser')
        
        current_category = "Update"
        current_blocks = []
        
        # Group elements by h3 tags
        for child in soup.contents:
            if child.name == 'h3':
                if current_blocks:
                    content_str = "".join(current_blocks).strip()
                    text_str = BeautifulSoup(content_str, 'html.parser').get_text().strip()
                    if current_category.strip().lower() != 'deprecated':
                        all_updates.append({
                            'date': date_str,
                            'category': current_category,
                            'html': content_str,
                            'text': text_str,
                            'link': entry_link,
                            'id': f"{entry_id}#{current_category}#{len(all_updates)}"
                        })
                    current_blocks = []
                current_category = child.get_text().strip()
            else:
                current_blocks.append(str(child))
                
        if current_blocks or current_category != "Update":
            content_str = "".join(current_blocks).strip()
            text_str = BeautifulSoup(content_str, 'html.parser').get_text().strip()
            if current_category.strip().lower() != 'deprecated':
                all_updates.append({
                    'date': date_str,
                    'category': current_category,
                    'html': content_str,
                    'text': text_str,
                    'link': entry_link,
                    'id': f"{entry_id}#{current_category}#{len(all_updates)}"
                })
            
    return all_updates

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    now = time.time()
    
    if not force_refresh and cache["data"] and (now - cache["last_fetched"] < CACHE_DURATION):
        return jsonify({
            "status": "success",
            "source": "cache",
            "last_fetched": cache["last_fetched"],
            "data": cache["data"]
        })
        
    try:
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        }
        response = requests.get(FEED_URL, headers=headers, timeout=15)
        response.raise_for_status()
        
        updates = parse_feed_content(response.content)
        
        cache["data"] = updates
        cache["last_fetched"] = now
        
        return jsonify({
            "status": "success",
            "source": "live",
            "last_fetched": now,
            "data": updates
        })
    except Exception as e:
        # If live fetch fails, fall back to cache if available
        if cache["data"]:
            return jsonify({
                "status": "success",
                "source": "cache_fallback",
                "error": str(e),
                "last_fetched": cache["last_fetched"],
                "data": cache["data"]
            })
        return jsonify({
            "status": "error",
            "message": f"Failed to fetch release notes: {str(e)}"
        }), 500

if __name__ == '__main__':
    # Run on localhost:5000 in debug mode
    app.run(host='127.0.0.1', port=5000, debug=True)
