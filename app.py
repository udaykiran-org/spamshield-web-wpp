# ══════════════════════════════════════
#  SPAMSHIELD — app.py
#  Flask Backend
#  Phase 1: Just serves the HTML
#  Phase 2: Will add /predict API route
#  Phase 3: Will add /predict-image route
# ══════════════════════════════════════

from flask import Flask, render_template

# Create Flask app
# __name__ tells Flask where to find templates/ and static/ folders
app = Flask(__name__)


# ── Route 1: Home page ──
# When user opens localhost:5000 → serve index.html
@app.route('/')
def home():
    return render_template('index.html')


# ══════════════════════════════════════
#  PHASE 2 — Uncomment this when ready:
#  This is the /predict API route that
#  your JavaScript will call via fetch()
# ══════════════════════════════════════

# from flask import request, jsonify
# import pickle
# import pandas as pd
# import numpy as np
# import re
# from scipy.sparse import hstack, csr_matrix
#
# # Load your saved ML model
# with open('spam_classifier_production.pkl', 'rb') as f:
#     bundle = pickle.load(f)
#
# model      = bundle['model']
# tfidf_char = bundle['tfidf_char']
# tfidf_word = bundle['tfidf_word']
# threshold  = bundle['threshold']
#
# @app.route('/predict', methods=['POST'])
# def predict():
#     data    = request.get_json()
#     message = data.get('message', '')
#
#     # Run your predict_safe function here
#     # Return JSON result
#     return jsonify({
#         'verdict'   : 1,
#         'confidence': 99.4,
#         'layer'     : 'ML_MODEL',
#         'triggers'  : [{'word': 'free', 'type': 'spam'}]
#     })


# ══════════════════════════════════════
#  Run the app
# ══════════════════════════════════════

if __name__ == '__main__':
    # debug=True → auto-restarts when you save changes
    # Great for development!
    app.run(debug=True, port=5000)