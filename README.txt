SMART MANDI — PYTHON 3.14 EDITION
=================================

This package is adjusted for Python 3.14.x (64-bit). It does not require you to install a second Python version.

STARTING THE WEBSITE
1. Extract the ZIP fully.
2. Open the extracted Smart_Mandi_AI_Connected folder.
3. If Windows Smart App Control blocks start.bat, do not turn Smart App Control off. Instead, open the folder in File Explorer, click the address bar, type cmd, and press Enter.
4. In the Command Prompt window, type: python run_smart_mandi.py
5. First setup downloads the required Python packages, including TensorFlow. It needs internet and may take several minutes. TensorFlow is a large download.
6. When the server starts, open Chrome at http://127.0.0.1:8000
7. Keep the black Command Prompt window open while using the website. Press CTRL+C to stop it.

PYTHON / TENSORFLOW
- Requires Windows 10/11, 64-bit Python 3.14.x, and internet for first-time setup.
- TensorFlow 2.22.0rc1 is used because the stable TensorFlow 2.21.0 package does not provide a Python 3.14 Windows wheel. 2.22.0rc1 is a pre-release; it is the available Python 3.14 build at the time this package was prepared.
- The setup creates a private .venv folder inside this project; it does not replace or uninstall your existing Python 3.14.3.

AI MODEL NOTES
- Includes the uploaded models/tomato_disease_cnn.keras file.
- Backend resizes photos to 224x224 RGB. Model contains its own 1/255 rescaling layer.
- class_names.json is set to the standard alphabetical PlantVillage tomato class order. This must be compared with the original training class_indices/class_names before relying on the disease label. Model output count is checked at startup.
- AI output is a screening estimate, not a confirmed diagnosis. Confirm with an agriculture expert before treatment.

OTHER WEBSITE MODULES
- Live weather / 7-day rainfall use Open-Meteo when internet is available.
- Crop suitability and soil analysis are illustrative rules, not certified agronomy advice.
- Mandi forecast chart uses illustrative demo values; it is not live mandi data and is not connected to the AgriIntel price model.

TROUBLESHOOTING
- If setup fails, send a screenshot of the full black Command Prompt window.
- If the browser cannot connect, ensure the server window remains open and reports that it is running.
- If Smart App Control blocks the batch file, use the Command Prompt method above. Do not disable Windows security controls.
