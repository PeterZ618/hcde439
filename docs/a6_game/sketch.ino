// Include the standard pitches header file for musical note definitions
#include "pitches.h"

// Define analog pin for joystick X-axis
const int joyXPin = A0;
// Define analog pin for joystick Y-axis
const int joyYPin = A1;
// Define digital pin for joystick push button
const int joyBtnPin = 2;
// Define digital pin for the piezo buzzer
const int buzzerPin = 8;
// Define digital pin for the red status LED (hit / game over)
const int redLedPin = 9;
// Define digital pin for the green status LED (coin / level up / victory)
const int greenLedPin = 10;

// ==========================================
// ★ CUSTOM MUSIC SHEETS (自定义曲谱区) ★
// ==========================================

// 1. Background music notes while playing (loops automatically)
int bgmNotes[] = {0,
    NOTE_G4, NOTE_C5, NOTE_C5, NOTE_E5, NOTE_E5, NOTE_C5, NOTE_G4,NOTE_G4,NOTE_G4,NOTE_G4, NOTE_D5,NOTE_C5,NOTE_B4,NOTE_A4, NOTE_G4, 
    0,
    NOTE_G4, NOTE_C5, NOTE_C5, NOTE_E5, NOTE_E5, NOTE_C5, NOTE_G4,NOTE_C5, NOTE_B4, NOTE_A4, NOTE_B4, NOTE_C5, NOTE_FS4, NOTE_G4, 
    0,
    NOTE_G4, NOTE_B4, NOTE_B4, NOTE_C5, NOTE_B4, NOTE_A4, NOTE_B4, NOTE_C5, NOTE_G4, NOTE_C5, NOTE_B4, NOTE_B4, NOTE_B4, NOTE_F5, NOTE_D5, NOTE_B4, NOTE_C5, 
    0, 
    NOTE_C5, NOTE_A4, NOTE_A4, NOTE_A4, NOTE_C5, NOTE_C5, NOTE_G4, NOTE_G4, NOTE_G4, NOTE_G4, NOTE_D5, NOTE_B4,NOTE_C5,
    };
// Background music note durations in milliseconds
int bgmDurs[]  = {180, 
 180, 180, 180, 180, 180, 360, 180, 180, 180, 180, 90, 90, 90, 90, 360, 
 180, 
 180, 180, 180, 180, 180, 360, 180, 180, 180, 90, 90, 180, 180, 360,
 180, 
 180, 180, 180, 90, 90, 90, 90, 360, 180, 180, 180, 180, 90, 90, 90, 90, 360,
 180,
 180, 180, 180, 180, 180, 360, 180, 180, 180, 180, 180, 180, 360,
 };

// Total number of notes in the background music
const int bgmLen = 63;

// 2. Hit by enemy plane sound notes
int hitNotes[] = {NOTE_C4, NOTE_D3, NOTE_AS3};
// Hit sound note durations in milliseconds
int hitDurs[]  = {90, 90, 180};
// Total number of notes in the hit sound110, 110
const int hitLen = 3;

// 3. Level up / promotion melody notes
int lvlNotes[] = {NOTE_C5, NOTE_E5, NOTE_D5, NOTE_F5, NOTE_E5, NOTE_G5};
// Level up note durations in milliseconds
int lvlDurs[]  = {80, 80, 80,80, 80,280};
// Total number of notes in the level up melody
const int lvlLen = 6;

// 4. Victory fanfare notes
int winNotes[] = {NOTE_C5, NOTE_E5, NOTE_G5, NOTE_D5, NOTE_G5, NOTE_B5,NOTE_C6};
// Victory note durations in milliseconds
int winDurs[]  = {130, 130, 130,130, 130, 130, 450};
// Total number of notes in the victory melody
const int winLen = 7;

// 5. Game over / defeat melody notes
int loseNotes[] = {NOTE_G4, NOTE_FS4, NOTE_F4, NOTE_E4, NOTE_DS4};
// Game over note durations in milliseconds
int loseDurs[]  = {200, 200, 200, 200, 500};
// Total number of notes in the defeat melody
const int loseLen = 5;

// 6. Coin pickup quick chime notes
int coinNotes[] = {NOTE_B5, NOTE_E6};
// Coin pickup note durations in milliseconds
int coinDurs[]  = {70, 140};
// Total number of notes in the coin chime
const int coinLen = 2;

// ==========================================

// Track whether background music should loop when no SFX is playing
bool bgmActive = false;
// Track the active track ID: 0=None, 1=BGM, 2=Hit, 3=LevelUp, 4=Win, 5=Lose, 6=Coin
int activeTrack = 0;
// Track the current note index in the active track
int noteIdx = 0;
// Save the BGM note index so it can resume after an SFX interrupts it
int bgmSavedIdx = 0;
// Track the timestamp when the current note started
unsigned long noteStartMs = 0;
// Track the duration of the current note including a short gap
unsigned long noteGapMs = 0;

// Track the last time joystick data was sent over Serial
unsigned long lastSendMs = 0;
// Track the timestamp when temporary LED flashes should turn off
unsigned long ledOffMs = 0;
// Track whether an LED flash timer is currently active
bool ledFlashActive = false;

// Helper function to start a specific music or sound effect track
void startTrack(int trackId) {
  // Set the active track ID
  activeTrack = trackId;
  // If starting or resuming BGM, restore the saved BGM position; otherwise start SFX from 0
  noteIdx = (trackId == 1) ? bgmSavedIdx : 0;
  // Force immediate playback on the next updateMusic call
  noteGapMs = 0;
  // Reset note start timer
  noteStartMs = millis();
}

// Helper function to play the next note without blocking the main loop
void updateMusic() {
  // Exit if no track is active
  if (activeTrack == 0) return;
  // Exit if the current note has not finished its duration yet
  if (millis() - noteStartMs < noteGapMs) return;

  // Declare pointers to hold the active track's notes and durations
  int* notes = nullptr;
  // Declare pointer for durations
  int* durs = nullptr;
  // Declare variable for track length
  int len = 0;

  // Select the corresponding arrays based on activeTrack ID
  if (activeTrack == 1) { notes = bgmNotes; durs = bgmDurs; len = bgmLen; }
  // Select hit sound arrays
  else if (activeTrack == 2) { notes = hitNotes; durs = hitDurs; len = hitLen; }
  // Select level up melody arrays
  else if (activeTrack == 3) { notes = lvlNotes; durs = lvlDurs; len = lvlLen; }
  // Select victory fanfare arrays
  else if (activeTrack == 4) { notes = winNotes; durs = winDurs; len = winLen; }
  // Select defeat melody arrays
  else if (activeTrack == 5) { notes = loseNotes; durs = loseDurs; len = loseLen; }
  // Select coin chime arrays
  else if (activeTrack == 6) { notes = coinNotes; durs = coinDurs; len = coinLen; }

  // Check if we have reached the end of the current track
  if (noteIdx >= len) {
    // If BGM itself finished, loop back to the beginning of BGM
    if (bgmActive && activeTrack == 1) {
      // Reset note index to 0 for seamless looping
      noteIdx = 0;
      // Reset saved BGM index to 0
      bgmSavedIdx = 0;
    }
    // If a short SFX (Hit/LevelUp/Coin) finished while BGM is active, resume BGM from saved spot
    else if (bgmActive && (activeTrack == 2 || activeTrack == 3 || activeTrack == 6)) {
      // Switch active track back to BGM
      activeTrack = 1;
      // Restore the exact note index where BGM was interrupted
      noteIdx = bgmSavedIdx;
      // Point to BGM notes
      notes = bgmNotes;
      // Point to BGM durations
      durs = bgmDurs;
    } else {
      // Stop playback completely for Win, Lose, or Paused states
      activeTrack = 0;
      // Silence the buzzer
      noTone(buzzerPin);
      // Exit the function
      return;
    }
  }

  // Get the frequency of the current note
  int freq = notes[noteIdx];
  // Get the duration of the current note
  int dur = durs[noteIdx];

  // Play the tone if frequency is greater than 0 (0 acts as a rest)
  if (freq > 0) {
    // Emit tone on the buzzer pin
    tone(buzzerPin, freq, dur);
  } else {
    // Silence the buzzer for a rest note
    noTone(buzzerPin);
  }

  // Record the start time of this note
  noteStartMs = millis();
  // Add a 20% gap between notes for crisp articulation
  noteGapMs = dur * 1.2;
  // Advance to the next note index
  noteIdx++;

  // Continuously save the next BGM note index whenever BGM is playing
  if (activeTrack == 1) {
    // Wrap around using modulo so the saved index is always valid
    bgmSavedIdx = noteIdx % bgmLen;
  }
}
// Setup runs once when the Arduino powers on
void setup() {
  // Start serial communication at 9600 baud for WebSerial
  Serial.begin(9600);
  // Configure joystick button pin with internal pull-up resistor
  pinMode(joyBtnPin, INPUT_PULLUP);
  // Configure buzzer pin as output
  pinMode(buzzerPin, OUTPUT);
  // Configure red LED pin as output
  pinMode(redLedPin, OUTPUT);
  // Configure green LED pin as output
  pinMode(greenLedPin, OUTPUT);
}

// Main loop runs continuously
void loop() {
  // 1. Check for incoming single-character commands from the p5.js webpage
  while (Serial.available() > 0) {
    // Read one command character from WebSerial
    char cmd = Serial.read();

    // Command 'P': Game is Playing (start/resume BGM)
    if (cmd == 'P') {
      // Enable BGM looping
      bgmActive = true;
      // Turn off both LEDs for clean gameplay state
      digitalWrite(redLedPin, LOW);
      // Turn off green LED
      digitalWrite(greenLedPin, LOW);
      // Start BGM track
      startTrack(1);
    }
    // Command 'S': Game is Stopped or Paused
    else if (cmd == 'S') {
      // Disable BGM looping
      bgmActive = false;
      // Stop active music track
      activeTrack = 0;
      // Silence the buzzer immediately
      noTone(buzzerPin);
    }
    // Command 'C': Coin collected
    else if (cmd == 'C') {
      // Flash green LED briefly
      digitalWrite(greenLedPin, HIGH);
      // Set LED turn-off timer to 200ms from now
      ledOffMs = millis() + 200;
      // Activate LED flash timer
      ledFlashActive = true;
      // Play coin chime
      startTrack(6);
    }
    // Command 'H': Hit by an enemy plane
    else if (cmd == 'H') {
      // Flash red LED briefly
      digitalWrite(redLedPin, HIGH);
      // Set LED turn-off timer to 350ms from now
      ledOffMs = millis() + 350;
      // Activate LED flash timer
      ledFlashActive = true;
      // Play hit sound effect
      startTrack(2);
    }
    // Command 'L': Level Up
    else if (cmd == 'L') {
      // Flash green LED for celebration
      digitalWrite(greenLedPin, HIGH);
      // Set LED turn-off timer to 500ms from now
      ledOffMs = millis() + 500;
      // Activate LED flash timer
      ledFlashActive = true;
      // Play level up melody
      startTrack(3);
    }
    // Command 'V': Victory
    else if (cmd == 'V') {
      // Reset saved BGM position so the next game starts from the beginning
      bgmSavedIdx = 0;
      // Stop BGM looping
      bgmActive = false;
      // Keep green LED lit to celebrate victory
      digitalWrite(greenLedPin, HIGH);
      // Ensure red LED is off
      digitalWrite(redLedPin, LOW);
      // Disable auto-off flash timer
      ledFlashActive = false;
      // Play victory fanfare
      startTrack(4);
    }
    // Command 'G': Game Over (Defeat)
    else if (cmd == 'G') {
      // Reset saved BGM position so the next game starts from the beginning
      bgmSavedIdx = 0;
      // Stop BGM looping
      bgmActive = false;
      // Reset saved BGM position so the next game starts from the beginning
      bgmSavedIdx = 0;
      // Keep red LED lit to indicate defeat
      digitalWrite(redLedPin, HIGH);
      // Ensure green LED is off
      digitalWrite(greenLedPin, LOW);
      // Disable auto-off flash timer
      ledFlashActive = false;
      // Play defeat melody
      startTrack(5);
    }
  }

  // 2. Turn off temporary LED flashes once their timer expires
  if (ledFlashActive && millis() >= ledOffMs) {
    // Turn off red LED
    digitalWrite(redLedPin, LOW);
    // Turn off green LED
    digitalWrite(greenLedPin, LOW);
    // Reset flash timer flag
    ledFlashActive = false;
  }

  // 3. Update the non-blocking music engine
  updateMusic();

  // 4. Send joystick readings to the webpage every 30 milliseconds
  if (millis() - lastSendMs >= 30) {
    // Update the last send timestamp
    lastSendMs = millis();
    // Read joystick X-axis (0 to 1023)
    int xVal = analogRead(joyXPin);
    // Read joystick Y-axis (0 to 1023)
    int yVal = analogRead(joyYPin);
    // Read joystick button (0 when pressed, 1 when released)
    int btnVal = digitalRead(joyBtnPin);

    // Send formatted CSV line: x,y,btn
    Serial.print(xVal);
    // Print comma separator
    Serial.print(",");
    // Print Y value
    Serial.print(yVal);
    // Print comma separator
    Serial.print(",");
    // Print button state with newline
    Serial.println(btnVal);
  }
}