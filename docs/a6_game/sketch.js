// Match the baud rate set in Arduino Serial.begin(9600)
const BAUD_RATE = 9600;
// Store the p5.webserial port object
let port;

// Store latest joystick X reading (center ~512)
let joyX = 512;
// Store latest joystick Y reading (center ~512)
let joyY = 512;
// Store current joystick button reading (1 = released, 0 = pressed)
let joyBtn = 1;
// Store previous joystick button state for edge detection
let lastJoyBtn = 1;

// Track current game state: "START", "PLAYING", "PAUSED", "WIN", "GAMEOVER"
let gameState = "START";
// Track player score
let score = 0;
// Track player remaining lives (HP)
let lives = 3;
// Track current difficulty level (1 to 3)
let level = 1;
// Track temporary invincibility frames after being hit
let invincibilityTimer = 0;
// Track temporary level-up banner display frames
let levelBannerTimer = 0;

// Store player jet position and size
let player = { x: 300, y: 420, size: 34 };
// Store active enemy planes array
let enemies = [];
// Store active gold coins array
let coins = [];
// Store background stars for parallax motion
let stars = [];

// p5.js setup function runs once at startup
function setup() {
  // Initialize p5.webserial connection
  setupSerial();
  // Create a 1920x1080 game canvas
  createCanvas(969, 680);
  // Populate 60 background stars
  for (let i = 0; i < 60; i++) {
    // Push a star with random position and speed
    stars.push({ x: random(width), y: random(height), speed: random(1, 3) });
  }

  // Attach click listener to the Connect button
  document.getElementById("connectBtn").addEventListener("click", onConnectButtonClicked);
  // Attach click listener to the Pause/Resume button
  document.getElementById("pauseBtn").addEventListener("click", togglePause);
  // Attach click listener to the Restart button
  document.getElementById("restartBtn").addEventListener("click", restartGame);
}

// Initialize the p5.webserial object and auto-open previously used ports
function setupSerial() {
  // Create the WebSerial instance from p5.webserial library
  port = createSerial();
  // Check for previously authorized serial ports
  let usedPorts = usedSerialPorts();
  // Automatically open the first previously used port if available
  if (usedPorts.length > 0) {
    // Open port at 9600 baud
    port.open(usedPorts[0], BAUD_RATE);
  }
}

// Handle Connect / Disconnect button click
function onConnectButtonClicked() {
  // Open port if currently closed
  if (!port.opened()) {
    // Prompt user to select Arduino port at 9600 baud
    port.open(BAUD_RATE);
  } else {
    // Close port if currently open
    port.close();
  }
}

// Update connect button label based on port status
function checkPort() {
  // Reference the HTML connect button
  let btn = document.getElementById("connectBtn");
  // Check if port is closed
  if (!port.opened()) {
    // Update button text to prompt connection
    btn.innerText = "Connect to Arduino";
    // Return false when disconnected
    return false;
  } else {
    // Update button text to allow disconnecting
    btn.innerText = "Disconnect";
    // Return true when connected
    return true;
  }
}

// Read all pending lines from Arduino so joystick input never lags
function readArduinoData() {
  // Keep reading while there are complete lines in the serial buffer
  while (port.available() > 0) {
    // Read one line terminated by newline
    let str = port.readUntil("\n");
    // Skip empty strings
    if (str.length === 0) break;
    // Trim whitespace and split CSV values
    let arr = str.trim().split(",");
    // Verify we received 3 valid numbers (X, Y, Button)
    if (arr.length === 3) {
      // Parse X value
      let parsedX = Number(arr[0]);
      // Parse Y value
      let parsedY = Number(arr[1]);
      // Parse Button value
      let parsedBtn = Number(arr[2]);
      // Update globals only if numbers are valid
      if (!isNaN(parsedX) && !isNaN(parsedY) && !isNaN(parsedBtn)) {
        // Store joystick X
        joyX = parsedX;
        // Store joystick Y
        joyY = parsedY;
        // Store joystick button
        joyBtn = parsedBtn;
        // Detect button press edge (1 -> 0) to toggle pause
        if (lastJoyBtn === 1 && joyBtn === 0) {
          // Toggle pause/resume on joystick press
          togglePause();
        }
        // Save button state for next frame
        lastJoyBtn = joyBtn;
      }
    }
  }
}

// Send a single-character command to Arduino via p5.webserial
function sendToArduino(cmdChar) {
  // Only write if the serial port is open
  if (port && port.opened()) {
    // Write command character to Arduino
    port.write(cmdChar);
  }
}

// Toggle between PLAYING and PAUSED states
function togglePause() {
  // Pause if currently playing
  if (gameState === "PLAYING") {
    // Switch state to PAUSED
    gameState = "PAUSED";
    // Tell Arduino to stop BGM
    sendToArduino("S");
  }
  // Resume if currently paused
  else if (gameState === "PAUSED") {
    // Switch state to PLAYING
    gameState = "PLAYING";
    // Tell Arduino to resume BGM
    sendToArduino("P");
  }
  // Start game if currently on START screen
  else if (gameState === "START") {
    // Start a fresh game
    restartGame();
  }
}

// Reset all game variables and start playing
function restartGame() {
  // Reset score to zero
  score = 0;
  // Reset lives to 3
  lives = 3;
  // Reset level to 1
  level = 1;
  // Reset invincibility timer
  invincibilityTimer = 0;
  // Reset level-up banner timer
  levelBannerTimer = 0;
  // Center player horizontally
  player.x = width / 2;
  // Position player near the bottom
  player.y = height - 80;
  // Clear enemy planes array
  enemies = [];
  // Clear coins array
  coins = [];
  // Set game state to PLAYING
  gameState = "PLAYING";
  // Tell Arduino to start BGM and reset LEDs
  sendToArduino("P");
}

// Handle keyboard shortcuts (P/Space to pause, R to restart)
function keyPressed() {
  // Press P or Space to pause/resume
  if (key === "p" || key === "P" || key === " ") {
    // Toggle pause state
    togglePause();
  }
  // Press R to restart the game
  if (key === "r" || key === "R") {
    // Restart game
    restartGame();
  }
}

// p5.js draw function runs 60 times per second
function draw() {
  // Check serial connection and read latest Arduino data if open
  if (checkPort()) {
    // Process incoming joystick CSV lines
    readArduinoData();
  }

  // Paint deep night sky background
  background(11, 16, 33);
  // Draw and animate scrolling stars
  drawStars();

  // Execute active gameplay updates only when PLAYING
  if (gameState === "PLAYING") {
    // Move player based on joystick or arrow keys
    updatePlayer();
    // Spawn and move enemy planes and coins
    updateObjects();
    // Check collisions with coins and enemy planes
    checkCollisions();
    // Check score for Level Up or Victory
    checkProgression();
  }

  // Draw all coins on screen
  drawCoins();
  // Draw all enemy planes on screen
  drawEnemies();
  // Draw the player jet
  drawPlayer();
  // Draw the top HUD (Score, Level, Lives)
  drawHUD();
  // Draw overlays for START, PAUSED, WIN, or GAMEOVER
  drawOverlays();
}

// Update player position using Arduino joystick or keyboard arrows
function updatePlayer() {
  // Calculate horizontal speed from joystick X with a deadzone around 512
  let dx = abs(joyX - 512) > 45 ? map(joyX, 0, 1023, -9, 9) : 0;

  // Calculate vertical speed from joystick Y with a deadzone around 512
  let dy = abs(joyY - 512) > 45 ? map(joyY, 0, 1023, -9, 9) : 0;

  // Allow keyboard arrows as fallback
  if (keyIsDown(LEFT_ARROW)) dx = -5;
  // Move right with right arrow
  if (keyIsDown(RIGHT_ARROW)) dx = 5;
  // Move up with up arrow
  if (keyIsDown(UP_ARROW)) dy = -5;
  // Move down with down arrow
  if (keyIsDown(DOWN_ARROW)) dy = 5;

  // Constrain player horizontally inside canvas
  player.x = constrain(player.x + dx, 25, width - 25);
  // Constrain player vertically inside canvas
  player.y = constrain(player.y + dy, 60, height - 25);

  // Decrease invincibility timer if active
  if (invincibilityTimer > 0) invincibilityTimer--;
  // Decrease level-up banner timer if active
  if (levelBannerTimer > 0) levelBannerTimer--;
}

// Spawn and move enemy planes and gold coins
function updateObjects() {
  // Determine enemy spawn interval based on current level
  let spawnInterval = max(18, 45 - level * 10);
  // Spawn a new enemy plane periodically
  if (frameCount % spawnInterval === 0) {
    // Add enemy plane at random X along top edge
    enemies.push({
      x: random(30, width - 30),
      y: -30,
      speed: random(2.5, 4.2) + level * 1.1,
      size: 32
    });
  }

  // Spawn a new gold coin every 65 frames
  if (frameCount % 65 === 0) {
    // Add coin at random X along top edge
    coins.push({
      x: random(30, width - 30),
      y: -20,
      speed: 2.6,
      size: 20
    });
  }

  // Move all enemy planes downward
  for (let i = enemies.length - 1; i >= 0; i--) {
    // Advance enemy Y position
    enemies[i].y += enemies[i].speed;
    // Remove enemy if off-screen
    if (enemies[i].y > height + 40) enemies.splice(i, 1);
  }

  // Move all coins downward
  for (let i = coins.length - 1; i >= 0; i--) {
    // Advance coin Y position
    coins[i].y += coins[i].speed;
    // Remove coin if off-screen
    if (coins[i].y > height + 30) coins.splice(i, 1);
  }
}

// Check collisions between player, coins, and enemy planes
function checkCollisions() {
  // Check coin pickups
  for (let i = coins.length - 1; i >= 0; i--) {
    // Measure distance between player and coin
    if (dist(player.x, player.y, coins[i].x, coins[i].y) < 28) {
      // Add 10 points
      score += 10;
      // Remove collected coin
      coins.splice(i, 1);
      // Send 'C' to Arduino for coin chime and green LED flash
      sendToArduino("C");
    }
  }

  // Check enemy plane hits when not invincible
  if (invincibilityTimer === 0) {
    // Loop through enemy planes
    for (let i = enemies.length - 1; i >= 0; i--) {
      // Measure distance between player and enemy
      if (dist(player.x, player.y, enemies[i].x, enemies[i].y) < 30) {
        // Deduct 1 life
        lives--;
        // Remove the enemy plane
        enemies.splice(i, 1);
        // Grant ~1 second of invincibility
        invincibilityTimer = 60;

        // Check if player ran out of lives
        if (lives <= 0) {
          // Transition to GAMEOVER state
          gameState = "GAMEOVER";
          // Send 'G' to Arduino for defeat music and red LED
          sendToArduino("G");
        } else {
          // Send 'H' to Arduino for hit sound and red LED flash
          sendToArduino("H");
        }
        // Exit loop after one hit
        break;
      }
    }
  }
}

// Check score thresholds for Level Up and Victory
function checkProgression() {
  // Promote to Level 2 at 50 points
  if (level === 1 && score >= 50) {
    // Set level to 2
    level = 2;
    // Show banner for 90 frames
    levelBannerTimer = 90;
    // Send 'L' to Arduino for level-up music
    sendToArduino("L");
  }
  // Promote to Level 3 at 120 points
  else if (level === 2 && score >= 120) {
    // Set level to 3
    level = 3;
    // Show banner for 90 frames
    levelBannerTimer = 90;
    // Send 'L' to Arduino for level-up music
    sendToArduino("L");
  }
  // Trigger Victory at 200 points
  else if (score >= 200) {
    // Transition to WIN state
    gameState = "WIN";
    // Send 'V' to Arduino for victory fanfare and green LED
    sendToArduino("V");
  }
}

// Draw scrolling starfield background
function drawStars() {
  // Set star color to soft white
  fill(255, 255, 255, 160);
  // Disable stroke
  noStroke();
  // Loop through stars
  for (let s of stars) {
    // Draw star dot
    ellipse(s.x, s.y, 2.5, 2.5);
    // Scroll star downward while playing
    if (gameState === "PLAYING") {
      // Advance star Y
      s.y += s.speed;
      // Wrap star back to top
      if (s.y > height) { s.y = 0; s.x = random(width); }
    }
  }
}

// Draw the player jet
function drawPlayer() {
  // Blink player during invincibility frames
  if (invincibilityTimer > 0 && floor(invincibilityTimer / 6) % 2 === 0) return;
  // Save drawing transform
  push();
  // Move origin to player position
  translate(player.x, player.y);
  // Set jet color to bright cyan
  fill(56, 189, 248);
  // Disable stroke
  noStroke();
  // Draw fuselage triangle
  triangle(0, -20, -18, 16, 18, 16);
  // Draw cockpit window
  fill(224, 242, 254);
  // Draw cockpit ellipse
  ellipse(0, -2, 8, 14);
  // Restore drawing transform
  pop();
}

// Draw all enemy fighter planes
function drawEnemies() {
  // Loop through enemies array
  for (let e of enemies) {
    // Save transform
    push();
    // Move origin to enemy position
    translate(e.x, e.y);
    // Set enemy body color to crimson red
    fill(239, 68, 68);
    // Disable stroke
    noStroke();
    // Draw downward-pointing enemy fuselage
    triangle(0, 18, -16, -12, 16, -12);
    // Draw enemy wings
    rect(-20, -6, 40, 6, 2);
    // Set tail fin color to dark red
    fill(185, 28, 28);
    // Draw enemy tail fin
    rect(-8, -16, 16, 5, 2);
    // Restore transform
    pop();
  }
}

// Draw all gold coins
function drawCoins() {
  // Loop through coins array
  for (let c of coins) {
    // Set coin fill to gold
    fill(250, 204, 21);
    // Set coin rim color
    stroke(202, 138, 4);
    // Set rim thickness
    strokeWeight(2);
    // Draw circular coin
    ellipse(c.x, c.y, c.size, c.size);
    // Disable stroke for text
    noStroke();
    // Set text color to dark amber
    fill(133, 77, 14);
    // Center align text
    textAlign(CENTER, CENTER);
    // Set text size
    textSize(12);
    // Render dollar sign
    text("$", c.x, c.y + 1);
  }
}

// Draw top status bar (Score, Level, HP) and bottom live joystick debug readout
function drawHUD() {
  // Draw semi-transparent top bar
  fill(15, 23, 42, 210);
  // Disable stroke
  noStroke();
  // Draw HUD rectangle
  rect(0, 0, width, 44);
  // Set HUD text color to white
  fill(255);
  // Set text size
  textSize(16);
  // Left-align score
  textAlign(LEFT, CENTER);
  // Display score and victory target
  text(`Score: ${score} / 200`, 16, 22);
  // Center-align level
  textAlign(CENTER, CENTER);
  // Display current level
  text(`Level ${level}`, width / 2, 22);
  // Right-align lives
  textAlign(RIGHT, CENTER);
  // Display hearts for remaining lives
  text(`HP: ${"❤️".repeat(max(0, lives))}`, width - 16, 22);

  // Display live Arduino joystick readout at bottom-left for easy debugging
  fill(148, 163, 184);
  // Set small font size
  textSize(12);
  // Left-align debug text
  textAlign(LEFT, BOTTOM);
  // Print live X, Y, and Button readings
  text(`Joystick -> X: ${joyX} | Y: ${joyY} | BTN: ${joyBtn}`, 12, height - 10);

  // Show temporary Level Up banner if active
  if (levelBannerTimer > 0 && gameState === "PLAYING") {
    // Set banner color to bright green
    fill(74, 222, 128);
    // Set large font size
    textSize(28);
    // Center align text
    textAlign(CENTER, CENTER);
    // Render level up text
    text(`LEVEL ${level}!`, width / 2, 95);
  }
}

// Draw modal overlays for START, PAUSED, WIN, and GAMEOVER states
function drawOverlays() {
  // Skip overlay during active gameplay
  if (gameState === "PLAYING") return;
  // Dim canvas with dark translucent layer
  fill(0, 0, 0, 165);
  // Disable stroke
  noStroke();
  // Cover entire canvas
  rect(0, 0, width, height);
  // Center align overlay text
  textAlign(CENTER, CENTER);
  // Set title color to white
  fill(255);
  // Set title font size
  textSize(34);

  // Display START screen
  if (gameState === "START") {
    // Draw title
    text("SKY DODGER", width / 2, height / 2 - 30);
    // Set subtitle font size
    textSize(16);
    // Draw instructions
    text("Connect Arduino, then press Restart or SPACE to start", width / 2, height / 2 + 20);
  }
  // Display PAUSED screen
  else if (gameState === "PAUSED") {
    // Draw paused title
    text("PAUSED", width / 2, height / 2 - 20);
    // Set subtitle font size
    textSize(16);
    // Draw resume prompt
    text("Press P, SPACE, or Joystick Button to resume", width / 2, height / 2 + 25);
  }
  // Display WIN screen
  else if (gameState === "WIN") {
    // Set victory color to gold
    fill(250, 204, 21);
    // Draw victory title
    text("VICTORY!", width / 2, height / 2 - 25);
    // Set subtitle color to white
    fill(255);
    // Set subtitle font size
    textSize(18);
    // Draw final score and restart prompt
    text(`Final Score: ${score}  |  Press R or Restart to play again`, width / 2, height / 2 + 25);
  }
  // Display GAMEOVER screen
  else if (gameState === "GAMEOVER") {
    // Set defeat color to red
    fill(248, 113, 113);
    // Draw game over title
    text("GAME OVER", width / 2, height / 2 - 25);
    // Set subtitle color to white
    fill(255);
    // Set subtitle font size
    textSize(18);
    // Draw final score and restart prompt
    text(`Final Score: ${score}  |  Press R or Restart to try again`, width / 2, height / 2 + 25);
  }
}