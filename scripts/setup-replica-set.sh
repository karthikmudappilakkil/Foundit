#!/bin/bash
set -e

echo "=== Foundit: Local MongoDB Replica Set Setup ==="
echo "This script configures a single-node replica set ('rs0') on local MongoDB"
echo "so that multi-document transactions can be tested locally."

# Check if mongosh is available
if ! command -v mongosh &> /dev/null; then
  echo "Error: mongosh is not installed or not in PATH."
  exit 1
fi

# Check current replica set status
RS_STATUS=$(mongosh --quiet --eval "try { rs.status().ok } catch(e) { 0 }" 2>/dev/null || echo "0")

if [ "$RS_STATUS" = "1" ]; then
  echo "✓ MongoDB is already running as a replica set."
  mongosh --quiet --eval "rs.status().set"
  exit 0
fi

echo "Current MongoDB instance is standalone. Checking configuration..."

CONF_FILE="/opt/homebrew/etc/mongod.conf"
if [ ! -f "$CONF_FILE" ]; then
  echo "Config file $CONF_FILE not found."
  echo "Please start mongod with: mongod --replSet rs0 --dbpath <your_db_path>"
  exit 1
fi

if grep -q "replSetName" "$CONF_FILE"; then
  echo "Replication already declared in $CONF_FILE."
else
  echo "Adding replication block to $CONF_FILE..."
  cat <<EOT >> "$CONF_FILE"

replication:
  replSetName: "rs0"
EOT
  echo "Updated $CONF_FILE."
fi

echo "Restarting MongoDB service via Homebrew..."
brew services restart mongodb-community@7.0 || brew services restart mongodb-community

echo "Waiting for MongoDB to restart (5 seconds)..."
sleep 5

echo "Initiating replica set 'rs0'..."
mongosh --quiet --eval "try { rs.initiate(); print('Replica set initiated successfully.'); } catch(e) { print('Initiate response: ' + e); }"

echo "Checking status..."
sleep 2
mongosh --quiet --eval "rs.status().ok"

echo "=== Setup complete! MongoDB is now ready for multi-document transactions. ==="
