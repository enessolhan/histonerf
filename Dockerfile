# Use Node.js with Python support
FROM node:20-slim

# Install Python and pip
RUN apt-get update && apt-get install -y \
    python3 \
    python3-pip \
    python3-venv \
    && rm -rf /var/lib/apt/lists/*

# Create symlinks for python
RUN ln -sf /usr/bin/python3 /usr/bin/python

WORKDIR /app

# Install Python dependencies
RUN pip3 install --break-system-packages numpy scipy scikit-image tifffile imagecodecs

# Install Node dependencies
COPY package*.json ./
RUN npm install

# Copy source code
COPY . .

# Build frontend
RUN npm run build

# Create required directories
RUN mkdir -p uploads output

# Expose port
EXPOSE 10000

# Start the server
ENV PORT=10000
CMD ["npx", "tsx", "server.ts"]
